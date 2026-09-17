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

import threading
import time
import json
import urllib.request
import urllib.error
from typing import Optional, Dict, Any, Callable

class SwordClient:
    def __init__(self, project_id: str, hub_url: str = "http://localhost:8001", agent_id: Optional[str] = None):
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
    def on_order(self, command_name: str, handler: Callable):
        """Registra una función a ejecutar cuando el usuario mande una orden desde el juego."""
        self._order_handlers[command_name] = handler
        if not self._running:
            self._start_order_polling()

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
                            orders = data.get("orders", [])
                            for o in orders:
                                cmd = o.get("command")
                                if cmd in self._order_handlers:
                                    try:
                                        self._order_handlers[cmd](o.get("params", {}))
                                    except Exception as err:
                                        print(f"[Sword] Error en handler '{cmd}': {err}")
                except Exception:
                    pass
                time.sleep(4)

        self._poll_thread = threading.Thread(target=_loop, daemon=True)
        self._poll_thread.start()

# --- EJEMPLO DE PRUEBA SI SE EJECUTA DIRECTAMENTE ---
if __name__ == "__main__":
    print("Iniciando prueba rápida de SwordClient...")
    client = SwordClient(project_id="CHATBOTDAVYMAT", hub_url="http://localhost:8000")
    client.report_event(message="Probando conexión desde script externo!", status="working")
    client.report_tokens(prompt_tokens=100, candidate_tokens=80, message="Tokens de prueba reportados")
    print("Reporte enviado exitosamente.")
