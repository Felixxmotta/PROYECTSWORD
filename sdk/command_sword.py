"""
SDK Conector PROYECTSWORD
=========================
Mini-librería sin dependencias pesadas (usa `requests` o `urllib`) para conectar
cualquier proyecto en Railway o Local a tu Centro de Mando Gamer.

Uso rápido en CHATBOTDAVYMAT o FONDOVECINOSDELAMESA:
---------------------------------------------------
from sdk.command_sword import SwordClient

sword = SwordClient(
    project_id="CHATBOTDAVYMAT",
    hub_url="http://localhost:8000"  # O tu URL pública de Railway cuando despliegues
)

# Al recibir un WhatsApp:
sword.report_event(message="Nuevo mensaje de WhatsApp recibido", increment_messages=1)

# Al llamar a Gemini con google-genai:
sword.report_tokens(prompt_tokens=150, candidate_tokens=85, message="Respuesta Gemini enviada")

# Si ocurre un error inesperado:
sword.report_error(message="Excepción en base de datos: Timeout")
"""

import inspect
import threading
import time
import json
import urllib.request
import urllib.error
from typing import Optional, Dict, Any, Callable

class SwordClient:
    def __init__(self, project_id: str, hub_url: str = "http://localhost:8001", agent_id: Optional[str] = None,
                 poll_interval: float = 4.0):
        self.poll_interval = poll_interval
        self.project_id = project_id.upper()
        self.hub_url = hub_url.rstrip("/")
        self.agent_id = agent_id or f"{self.project_id.lower()}_agent"
        self._order_handlers: Dict[str, Callable] = {}
        self._running = False
        self._poll_thread = None

    def _send_post(self, endpoint: str, payload: dict) -> bool:
        """Envía peticiones HTTP en segundo plano para no bloquear nunca tu aplicación principal."""
        def _request_worker():
            url = f"{self.hub_url}{endpoint}"
            try:
                data = json.dumps(payload).encode("utf-8")
                req = urllib.request.Request(url, data=data, headers={"Content-Type": "application/json"})
                with urllib.request.urlopen(req, timeout=3) as resp:
                    return resp.status in (200, 201)
            except Exception as e:
                # Silencioso para no romper la app en producción si el juego está apagado
                return False

        t = threading.Thread(target=_request_worker, daemon=True)
        t.start()
        return True

    def report_event(
        self,
        message: str,
        status: str = "working",
        tokens: Optional[Dict[str, Any]] = None,
        increment_messages: int = 0,
        metadata: Optional[Dict[str, Any]] = None
    ):
        """Notifica un evento general o cambio de estado al tablero 3D."""
        payload = {
            "project_id": self.project_id,
            "agent_id": self.agent_id,
            "status": status,
            "message": message,
            "tokens": tokens,
            "increment_messages": increment_messages,
            "metadata": metadata or {}
        }
        return self._send_post("/api/v1/event", payload)

    def report_tokens(
        self,
        prompt_tokens: int = 0,
        candidate_tokens: int = 0,
        total_tokens: Optional[int] = None,
        cost_usd: Optional[float] = None,
        message: str = "Tokens de IA consumidos"
    ):
        """Notifica consumo de tokens de Gemini, OpenAI u otros LLMs."""
        total = total_tokens or (prompt_tokens + candidate_tokens)
        cost = cost_usd if cost_usd is not None else round(total * 0.00000035, 6)
        
        return self.report_event(
            message=message,
            status="working",
            tokens={
                "prompt": prompt_tokens,
                "candidates": candidate_tokens,
                "total": total,
                "cost": cost
            }
        )

    def report_error(self, message: str):
        """Notifica un error para activar la animación de tropiezo / alerta."""
        return self.report_event(message=message, status="error")

    def report_success(self, message: str):
        """Notifica una operación exitosa para activar el festejo / confeti."""
        return self.report_event(message=message, status="celebrating")

    # --- ESCUCHA DE ÓRDENES (BIDIRECCIONAL) ---
    # Ciclo de vida de cada orden en el Centro de Mando:
    #   confirmed (Railway la registró) -> delivered (este worker la recogió) -> executed | failed
    def on_order(self, command_name: str, handler: Callable):
        """Registra el handler de una orden enviada desde el juego.

        handler(params) o handler(params, order). Lo que devuelva se informa como resultado
        ("executed"); si lanza una excepción se informa "failed" con el mensaje del error.
        """
        self._order_handlers[command_name] = handler
        self.start_order_listener()

    def start_order_listener(self):
        """Empieza a escuchar órdenes (también sin handlers propios: 'ping' se responde solo)."""
        if not self._running:
            self._start_order_polling()

    def stop_order_listener(self):
        self._running = False

    def _post_json(self, endpoint: str, payload: dict, timeout: float = 5.0):
        data = json.dumps(payload, default=str).encode("utf-8")
        req = urllib.request.Request(f"{self.hub_url}{endpoint}", data=data,
                                     headers={"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status

    def _report_result(self, order_id: str, status: str, result: Any = None,
                       error: Optional[str] = None, duration_ms: Optional[int] = None):
        """Informa executed/failed al hub. Reintenta ante fallos de red; 404 = orden legada sin historial."""
        payload = {"project_id": self.project_id, "status": status, "result": result,
                   "error": error, "duration_ms": duration_ms}
        for attempt in range(3):
            try:
                self._post_json(f"/api/v1/orders/{order_id}/result", payload)
                return True
            except urllib.error.HTTPError as e:
                if e.code in (404, 409):  # no existe en el historial / ya registrada: reintentar no ayuda
                    return False
                err = e
            except Exception as e:
                err = e
            time.sleep(1 + attempt)
        print(f"[Sword] No se pudo informar el resultado de {order_id}: {err}")
        return False

    def _builtin_ping(self, params: dict):
        return {"pong": True, "project_id": self.project_id, "worker_time": time.strftime("%H:%M:%S")}

    def _run_order(self, order: dict):
        order_id = order.get("order_id")
        cmd = order.get("command")
        params = order.get("params", {}) or {}
        handler = self._order_handlers.get(cmd) or ({"ping": self._builtin_ping}.get(cmd))
        if handler is None:
            self._report_result(order_id, "failed", error=f"Sin handler registrado para '{cmd}' en {self.project_id}")
            return
        started = time.time()
        try:
            try:
                accepts_order = len(inspect.signature(handler).parameters) >= 2
            except (TypeError, ValueError):
                accepts_order = False
            result = handler(params, order) if accepts_order else handler(params)
            self._report_result(order_id, "executed", result=result,
                                duration_ms=int((time.time() - started) * 1000))
        except Exception as err:
            print(f"[Sword] Error en handler '{cmd}': {err}")
            self._report_result(order_id, "failed", error=f"{type(err).__name__}: {err}",
                                duration_ms=int((time.time() - started) * 1000))

    def _start_order_polling(self):
        self._running = True
        def _loop():
            while self._running:
                try:
                    url = f"{self.hub_url}/api/v1/orders/{self.project_id}"
                    req = urllib.request.Request(url, headers={"Content-Type": "application/json"})
                    with urllib.request.urlopen(req, timeout=5) as resp:
                        if resp.status == 200:
                            data = json.loads(resp.read().decode("utf-8"))
                            # Las órdenes se ejecutan en serie: un handler lento retrasa las siguientes
                            for o in data.get("orders", []):
                                self._run_order(o)
                except Exception:
                    pass
                time.sleep(self.poll_interval)

        self._poll_thread = threading.Thread(target=_loop, daemon=True)
        self._poll_thread.start()

# --- EJEMPLO DE PRUEBA SI SE EJECUTA DIRECTAMENTE ---
if __name__ == "__main__":
    print("Iniciando prueba rápida de SwordClient...")
    client = SwordClient(project_id="CHATBOTDAVYMAT", hub_url="http://localhost:8000")
    client.report_event(message="Probando conexión desde script externo!", status="working")
    client.report_tokens(prompt_tokens=100, candidate_tokens=80, message="Tokens de prueba reportados")
    print("Reporte enviado exitosamente.")
