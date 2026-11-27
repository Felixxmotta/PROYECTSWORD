import asyncio
import json
import logging
import os
import sqlite3
import threading
import time
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from datetime import datetime
from typing import Dict, List, Optional, Any, Literal
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

log = logging.getLogger("uvicorn.error")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Guardado diferido en segundo plano + volcado final al apagar (Railway envía SIGTERM al redeplegar)
    log.info(f"💾 Persistencia SQLite: {DB_PATH.name} | volumen/ruta persistente configurada: {DURABLE_STORAGE}")
    if not DURABLE_STORAGE:
        log.warning("⚠️  Sin volumen: el archivo vive en el disco efímero del contenedor y se pierde al redesplegar. "
              "Monta un Volume en Railway (define RAILWAY_VOLUME_MOUNT_PATH) o usa DATA_DIR/DB_PATH.")
    task = asyncio.create_task(_persist_loop())
    try:
        yield
    finally:
        task.cancel()
        await flush_state(force=True)

app = FastAPI(title="PROYECTSWORD - Centro de Mando Gamer & Telemetría", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- MODELOS DE DATOS ---
class TokenPayload(BaseModel):
    prompt: int = 0
    candidates: int = 0
    total: int = 0
    cost: float = 0.0

class EventPayload(BaseModel):
    project_id: str
    agent_id: Optional[str] = None
    status: str = "working"  # idle, working, error, celebrating, sleeping
    message: str
    tokens: Optional[TokenPayload] = None
    increment_messages: int = 0
    metadata: Optional[Dict[str, Any]] = None

class OrderPayload(BaseModel):
    project_id: str
    agent_id: Optional[str] = None
    command: str  # e.g. "ping", "restart", "pause", "simulate_job", "send_test_message"
    params: Optional[Dict[str, Any]] = None

class OrderResultPayload(BaseModel):
    project_id: str
    status: Literal["executed", "failed"]
    result: Optional[Any] = None
    error: Optional[str] = None
    duration_ms: Optional[int] = None

class ChecklistAddPayload(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    category: Optional[str] = Field(default=None, max_length=40)
    submodule: Optional[str] = Field(default=None, max_length=60)  # solo se usa en DAVYMAT (pestañas de módulos)

class ChecklistTogglePayload(BaseModel):
    task_id: str
    done: Optional[bool] = None

# --- ESTADO CENTRAL EN MEMORIA ---
WORLD_STATE = {
    "summary": {
        "total_tokens_today": 0,
        "total_cost_today_usd": 0.0,
        "total_messages_today": 0,
        "active_agents": 7,
        "railway_status": "online",
        "last_ping_ms": 38
    },
    "projects": {
        "FARO_AI": {
            "id": "FARO_AI",
            "name": "Gran Faro de Alejandría (Núcleo IA)",
            "theme": "pharos_lighthouse",
            "stage": "Núcleo Central IA",
            "badge": "Orquestador Supremo IA",
            "railway_url": "https://web-production-9d857.up.railway.app",
            "status": "idle",
            "tokens_today": 0,
            "cost_today": 0.0,
            "messages_today": 0,
            "island": {
                "x": 0,
                "z": 0,
                "color": "#eab308"
            },
            "agents": [
                {
                    "id": "faro_guardian",
                    "name": "Oráculo IA (El Guardián del Faro)",
                    "role": "Supervisor Global de Modelos & Telemetría",
                    "avatar": "pharos_oracle",
                    "status": "idle",
                    "mood": "Vigilancia activa de los 6 reinos",
                    "current_task": "Canalizando telemetría, balance de tokens y supervisión de agentes",
                    "bubble": "¡El Faro ilumina los caminos de todo el imperio! 🏛️✨",
                    "bubble_time": time.time()
                }
            ],
            "checklist": [
                {"id": "fa1", "title": "Supervisión de salud de conexión con Railway Hub", "done": True, "category": "Infraestructura"},
                {"id": "fa2", "title": "Orquestación y balanceo de cuotas de tokens Gemini Flash", "done": True, "category": "IA"},
                {"id": "fa3", "title": "Matriz de alertas en tiempo real y detección de caídas", "done": True, "category": "Telemetría"},
                {"id": "fa4", "title": "Enlace autónomo inter-islas (Ventas, Chats y Finanzas)", "done": False, "category": "Ecosistema"}
            ],
            "logs": [
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Gran Faro de Alejandría activo. Haz de luz barriendo el mar del archipiélago.", "type": "info"},
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Telemetría central de PROYECTSWORD enlazada correctamente.", "type": "info"}
            ],
            "pending_orders": []
        },
        "DAVYMAT": {
            "id": "DAVYMAT",
            "name": "DavyMat",
            "theme": "tech_tower",
            "stage": "Producción en Railway",
            "badge": "Empresa Matriz & Polis Comercial",
            "railway_url": "https://chatbotdavymat.up.railway.app",
            "status": "idle",
            "tokens_today": 0,
            "cost_today": 0.0,
            "messages_today": 0,
            "island": {
                "x": -16,
                "z": -9,
                "color": "#4f46e5"
            },
            "submodules": [
                {
                    "id": "chatbot_davymat",
                    "name": "Chatbot DavyMat",
                    "tag": "IA & WhatsApp",
                    "type": "microproject",
                    "badge": "Micro-proyecto IA",
                    "description": "Atención al cliente 24/7 y cotizaciones con Meta Cloud API y Gemini Flash",
                    "status": "online"
                },
                {
                    "id": "inventario_davymat",
                    "name": "Catálogo & Repuestos",
                    "tag": "Inventario",
                    "type": "function",
                    "badge": "Función Inventario",
                    "description": "Base de datos técnica de referencias y precios para motos",
                    "status": "online"
                },
                {
                    "id": "crm_ventas_davymat",
                    "name": "Gestión Comercial",
                    "tag": "Ventas & Caja",
                    "type": "function",
                    "badge": "Función Comercial",
                    "description": "Seguimiento de pedidos, recaudos y pasarelas de pago",
                    "status": "online"
                }
            ],
            "agents": [
                {
                    "id": "davy_bot",
                    "name": "DavyBot (El Sabio)",
                    "role": "Asistente WhatsApp & Gemini (Microproyecto DavyMat)",
                    "avatar": "wizard_bean",
                    "status": "idle",
                    "mood": "Esperando mensajes",
                    "current_task": "Guardia de atención al cliente activa",
                    "bubble": "",
                    "bubble_time": time.time()
                }
            ],
            "checklist": [
                {"id": "d1", "title": "Webhook de WhatsApp activo en Meta Cloud API", "done": True, "category": "Chatbot IA", "submodule": "chatbot_davymat"},
                {"id": "d2", "title": "Prompt y memoria de contexto con Gemini Flash", "done": True, "category": "Chatbot IA", "submodule": "chatbot_davymat"},
                {"id": "d3", "title": "Enlace directo con catálogo de E-Commerce", "done": False, "category": "Chatbot IA", "submodule": "chatbot_davymat"},
                {"id": "d4", "title": "Envío automático de cotizaciones en PDF al cliente", "done": False, "category": "Chatbot IA", "submodule": "chatbot_davymat"},
                {"id": "inv1", "title": "Sincronización de BASEDEDATOSPRECIOSDAVYMAT.xlsx", "done": True, "category": "Inventario", "submodule": "inventario_davymat"},
                {"id": "inv2", "title": "Normalización de referencias y códigos SKU para motos", "done": True, "category": "Catálogo", "submodule": "inventario_davymat"},
                {"id": "inv3", "title": "Alerta automática de stock crítico en bodega", "done": False, "category": "Operaciones", "submodule": "inventario_davymat"},
                {"id": "crm1", "title": "Registro de clientes y órdenes confirmadas", "done": True, "category": "Ventas", "submodule": "crm_ventas_davymat"},
                {"id": "crm2", "title": "Botón de pago rápido por Nequi / Daviplata / Wompi", "done": False, "category": "Caja", "submodule": "crm_ventas_davymat"},
                {"id": "crm3", "title": "Dashboard de métricas de conversión comercial", "done": False, "category": "Métricas", "submodule": "crm_ventas_davymat"}
            ],
            "logs": [
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Empresa DavyMat enlazada al Centro de Mando PROYECTSWORD.", "type": "info"},
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Microproyecto Chatbot DavyMat activo en guardia de atención.", "type": "info"}
            ],
            "pending_orders": []
        },
        "FONDOVECINOSDELAMESA": {
            "id": "FONDOVECINOSDELAMESA",
            "name": "Fondo Vecinos de la Mesa",
            "theme": "gold_vault",
            "stage": "Producción en Railway",
            "badge": "Streamlit & Finanzas",
            "railway_url": "https://fondovecinos.up.railway.app",
            "status": "idle",
            "tokens_today": 0,
            "cost_today": 0.0,
            "messages_today": 0,
            "island": {
                "x": 16,
                "z": -9,
                "color": "#10b981"
            },
            "agents": [
                {
                    "id": "fondo_accountant",
                    "name": "Don Frijol (El Contador)",
                    "role": "Gestor de Ahorros y Liquidaciones",
                    "avatar": "accountant_bean",
                    "status": "idle",
                    "mood": "Cuentas en orden",
                    "current_task": "Monitoreando consultas de balances",
                    "bubble": "Todo cuadrado por aquí 🪙",
                    "bubble_time": time.time()
                }
            ],
            "checklist": [
                {"id": "f1", "title": "Cálculo de rendimientos mensuales automatizado", "done": True, "category": "Finanzas"},
                {"id": "f2", "title": "Generación de extractos en Streamlit", "done": True, "category": "Finanzas"},
                {"id": "f3", "title": "Notificaciones automáticas de cuota vía WhatsApp", "done": False, "category": "Roadmap"}
            ],
            "logs": [
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Servicio FONDOVECINOSDELAMESA enlazado a PROYECTSWORD.", "type": "info"}
            ],
            "pending_orders": []
        },
        "ECOMMERCE": {
            "id": "ECOMMERCE",
            "name": "E-Commerce Automatizado",
            "theme": "automated_market",
            "stage": "En Desarrollo (Roadmap)",
            "badge": "Ventas & Catálogo IA",
            "railway_url": "",
            "status": "idle",
            "tokens_today": 0,
            "cost_today": 0.0,
            "messages_today": 0,
            "island": {
                "x": -17,
                "z": 12,
                "color": "#ec4899"
            },
            "agents": [
                {
                    "id": "ecom_bot",
                    "name": "ShopBot (El Mercader)",
                    "role": "Orquestador de Ventas & Despacho",
                    "avatar": "merchant_bean",
                    "status": "idle",
                    "mood": "Esperando clientes",
                    "current_task": "Estructurando catálogo de productos y checkout",
                    "bubble": "¡Marketplace listo para vender! 🛒📦",
                    "bubble_time": time.time()
                }
            ],
            "checklist": [
                {"id": "ec1", "title": "Arquitectura y base de datos de productos (SKU, stock, precios)", "done": True, "category": "Arquitectura"},
                {"id": "ec2", "title": "Integración con pasarela de pago (Wompi / Bold / MercadoPago)", "done": False, "category": "Pagos"},
                {"id": "ec3", "title": "Conexión directa con Chatbot DavyMat para cierre de ventas por chat", "done": False, "category": "IA"},
                {"id": "ec4", "title": "Webhooks de confirmación y generación automática de guía de envío", "done": False, "category": "Logística"},
                {"id": "ec5", "title": "Dashboard en vivo de ventas, carritos abandonados y conversión", "done": False, "category": "Métricas"}
            ],
            "logs": [
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Isla E-Commerce conectada a Chatbot DavyMat mediante puente comercial.", "type": "info"},
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Checklist de desarrollo inicial generado.", "type": "info"}
            ],
            "pending_orders": []
        },
        "STAND": {
            "id": "STAND",
            "name": "Stand Experiencial (Eventos Masivos)",
            "theme": "stadium_stand",
            "stage": "En Desarrollo (Roadmap)",
            "badge": "Fotomatón, Cerveza & Merch",
            "railway_url": "",
            "status": "idle",
            "tokens_today": 0,
            "cost_today": 0.0,
            "messages_today": 0,
            "island": {
                "x": 17,
                "z": 12,
                "color": "#0ea5e9"
            },
            "agents": [
                {
                    "id": "stand_promoter",
                    "name": "PromoBean (El Festejero)",
                    "role": "Director Creativo de Experiencia",
                    "avatar": "party_bean",
                    "status": "idle",
                    "mood": "En reposo para el próximo partido",
                    "current_task": "Armando kit de pintucaritas, fotos y cervezas",
                    "bubble": "¡La foto que todos querrán en su Instagram! 📸⚽🍺",
                    "bubble_time": time.time()
                }
            ],
            "checklist": [
                {"id": "st1", "title": "Definición del gancho viral: Cerveza económica + Pintucaritas gratis + Foto top", "done": True, "category": "Modelo"},
                {"id": "st2", "title": "Diseño del backing / photocall temático (Millonarios / El Campín)", "done": False, "category": "Creativo"},
                {"id": "st3", "title": "Cotización de insumos al por mayor (pinturas antialérgicas, vasos, cerveza)", "done": False, "category": "Costos"},
                {"id": "st4", "title": "Permiso de espacio temporal y logística de transporte rápido", "done": False, "category": "Logística"},
                {"id": "st5", "title": "QR en el marco de fotos para viralización en Instagram / TikTok", "done": False, "category": "Marketing"},
                {"id": "st6", "title": "Cobro rápido por código QR (Nequi / Daviplata)", "done": False, "category": "Caja"}
            ],
            "logs": [
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Isla Stand Experiencial inaugurada en PROYECTSWORD.", "type": "info"}
            ],
            "pending_orders": []
        },
        "APUESTASDEPORTIVAS": {
            "id": "APUESTASDEPORTIVAS",
            "name": "Agente IA Apuestas Deportivas",
            "theme": "sports_analytics",
            "stage": "En Desarrollo (Roadmap)",
            "badge": "Probabilidad & Value Bets",
            "railway_url": "",
            "status": "idle",
            "tokens_today": 0,
            "cost_today": 0.0,
            "messages_today": 0,
            "island": {
                "x": 0,
                "z": -20,
                "color": "#8b5cf6"
            },
            "agents": [
                {
                    "id": "quant_bot",
                    "name": "QuantBean (El Analista)",
                    "role": "Estratega de Probabilidad Cuantitativa",
                    "avatar": "quant_bean",
                    "status": "idle",
                    "mood": "Monitoreando cuotas con valor",
                    "current_task": "Calibrando distribuciones Poisson y Criterio de Kelly",
                    "bubble": "Analizando cuotas con valor esperado positivo 📈⚽",
                    "bubble_time": time.time()
                }
            ],
            "checklist": [
                {"id": "ap1", "title": "Modelado matemático de valor esperado (+EV) y gestión de bankroll (Kelly)", "done": True, "category": "Matemática"},
                {"id": "ap2", "title": "Extractor / Scraper de cuotas en vivo (BetPlay, Wplay, Rushbet)", "done": False, "category": "Scraper"},
                {"id": "ap3", "title": "Backtesting con base histórica de partidos de fútbol (5 temporadas)", "done": False, "category": "Datos"},
                {"id": "ap4", "title": "Agente de decisión con LLM para análisis de noticias y alineaciones", "done": False, "category": "IA"},
                {"id": "ap5", "title": "Bot de alertas en Telegram para oportunidades de cuota con +15% de valor", "done": False, "category": "Alertas"},
                {"id": "ap6", "title": "Sistema de seguridad y corte de pérdidas (Stop Loss estricto)", "done": False, "category": "Riesgo"}
            ],
            "logs": [
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Isla de Apuestas Deportivas lista para análisis probabilístico.", "type": "info"}
            ],
            "pending_orders": []
        },
        "CRECIMIENTO_PERSONAL": {
            "id": "CRECIMIENTO_PERSONAL",
            "name": "Crecimiento Personal (RPG de Vida)",
            "theme": "personal_rpg",
            "stage": "En Desarrollo (Hábitos & Tracker)",
            "badge": "Nutrición, Gym & Inglés",
            "railway_url": "",
            "status": "idle",
            "tokens_today": 0,
            "cost_today": 0.0,
            "messages_today": 0,
            "island": {
                "x": 0,
                "z": 20,
                "color": "#f97316"
            },
            "subzones": [
                {"name": "NUTRICIÓN Y GYM", "icon": "💪", "desc": "Macros, fuerza y rutinas diarias"},
                {"name": "ENGLISH TRAINING", "icon": "🇬🇧", "desc": "Listening, speaking y vocabulario"}
            ],
            "agents": [
                {
                    "id": "coach_bean",
                    "name": "Coach Frijol (El Sensei)",
                    "role": "Mentor de Hábitos, Fitness & Idiomas",
                    "avatar": "coach_bean",
                    "status": "idle",
                    "mood": "Listo para la sesión de hoy",
                    "current_task": "Supervisando marcas de gimnasio y lección de inglés",
                    "bubble": "¡Disciplina es libertad! ¡A entrenar y practicar inglés! 🏋️‍♂️📚",
                    "bubble_time": time.time()
                }
            ],
            "checklist": [
                {"id": "cp1", "title": "🏋️‍♂️ GYM: Cumplir rutina de fuerza del día con sobrecarga progresiva", "done": False, "category": "Nutrición & Gym"},
                {"id": "cp2", "title": "🥩 NUTRICIÓN: Cumplir requerimiento diario de proteína y 3L de agua", "done": False, "category": "Nutrición & Gym"},
                {"id": "cp3", "title": "⚖️ TRACKER: Registrar pesos y marcas personales de la semana (PRs)", "done": False, "category": "Nutrición & Gym"},
                {"id": "cp4", "title": "🎧 LISTENING: 20 minutos de escucha activa en inglés (Podcast/Tech)", "done": False, "category": "English Training"},
                {"id": "cp5", "title": "🗣️ SPEAKING: Práctica de conversación o Shadowing (15 min)", "done": False, "category": "English Training"},
                {"id": "cp6", "title": "📖 VOCABULARIO: Aprender e incorporar 10 expresiones clave en inglés", "done": False, "category": "English Training"}
            ],
            "logs": [
                {"time": datetime.now().strftime("%H:%M:%S"), "text": "Isla Crecimiento Personal fundada con distritos de Fitness e Inglés.", "type": "info"}
            ],
            "pending_orders": []
        }
    }
}

# --- PERSISTENCIA DE WORLD_STATE (SQLite, solo librería estándar) ---
# Ruta: DB_PATH > DATA_DIR > RAILWAY_VOLUME_MOUNT_PATH (volumen de Railway) > ./data (local).
def _resolve_db_path() -> Path:
    explicit = os.getenv("DB_PATH")
    if explicit:
        return Path(explicit)
    base = os.getenv("DATA_DIR") or os.getenv("RAILWAY_VOLUME_MOUNT_PATH") or str(Path(__file__).parent / "data")
    return Path(base) / "world_state.db"

DB_PATH = _resolve_db_path()
DURABLE_STORAGE = bool(os.getenv("DB_PATH") or os.getenv("DATA_DIR") or os.getenv("RAILWAY_VOLUME_MOUNT_PATH"))

# Solo se persiste lo dinámico; la metadata (nombres, islas, agentes) sigue viniendo del código.
# "status" no se persiste a propósito: es transitorio y no debe quedar en "error" tras un reinicio.
PERSISTED_PROJECT_KEYS = ("tokens_today", "cost_today", "messages_today", "logs", "pending_orders", "orders")
PERSISTED_SUMMARY_KEYS = ("total_tokens_today", "total_cost_today_usd", "total_messages_today")
DEFAULT_PROJECT_IDS = set(WORLD_STATE["projects"].keys())
DEFAULT_CHECKLIST_IDS = {
    pid: [it["id"] for it in proj.get("checklist", []) if "id" in it]
    for pid, proj in WORLD_STATE["projects"].items()
}
MAX_CHECKLIST_ITEMS = 200

_db_lock = threading.Lock()
_dirty = False
_last_saved_at: Optional[str] = None

def _db_connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), timeout=10)
    conn.execute(
        "CREATE TABLE IF NOT EXISTS snapshot ("
        "id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL, saved_at TEXT NOT NULL)"
    )
    return conn

def _build_snapshot() -> dict:
    snap = {"version": 1, "summary": {k: WORLD_STATE["summary"].get(k) for k in PERSISTED_SUMMARY_KEYS}, "projects": {}}
    for pid, proj in WORLD_STATE["projects"].items():
        if pid in DEFAULT_PROJECT_IDS:
            entry = {k: proj[k] for k in PERSISTED_PROJECT_KEYS if k in proj}
            # Lista completa (incluye tareas agregadas) + ids por defecto conocidos: lo que falte de ellos fue eliminado
            entry["checklist"] = proj.get("checklist", [])
            entry["checklist_seen_ids"] = DEFAULT_CHECKLIST_IDS.get(pid, [])
            snap["projects"][pid] = {"kind": "default", **entry}
        else:  # proyecto creado dinámicamente vía /api/v1/event: se guarda completo
            snap["projects"][pid] = {"kind": "custom", "project": proj}
    return snap

def _write_snapshot(text: str) -> None:
    with _db_lock:
        conn = _db_connect()
        try:
            with conn:  # transacción atómica
                conn.execute(
                    "INSERT OR REPLACE INTO snapshot (id, data, saved_at) VALUES (1, ?, ?)",
                    (text, datetime.now().isoformat(timespec="seconds")),
                )
        finally:
            conn.close()

def load_world_state() -> None:
    """Superpone el último snapshot sobre los valores por defecto. Si falla, arranca limpio sin romper la app."""
    global _last_saved_at
    if not DB_PATH.exists():
        log.info(f"💾 Sin snapshot previo en {DB_PATH.name}: se parte del estado por defecto.")
        return
    try:
        with _db_lock:
            conn = _db_connect()
            try:
                row = conn.execute("SELECT data, saved_at FROM snapshot WHERE id = 1").fetchone()
            finally:
                conn.close()
        if not row:
            return
        snap = json.loads(row[0])
        for k, v in (snap.get("summary") or {}).items():
            if k in PERSISTED_SUMMARY_KEYS and v is not None:
                WORLD_STATE["summary"][k] = v
        for pid, entry in (snap.get("projects") or {}).items():
            if entry.get("kind") == "custom" and isinstance(entry.get("project"), dict):
                proj = entry["project"]
                proj["status"] = "idle"
                WORLD_STATE["projects"][pid] = proj
            elif pid in WORLD_STATE["projects"]:
                proj = WORLD_STATE["projects"][pid]
                for k in PERSISTED_PROJECT_KEYS:
                    if k in entry:
                        proj[k] = entry[k]
                if isinstance(entry.get("checklist"), list):
                    code_items = {it["id"]: it for it in proj.get("checklist", []) if "id" in it}
                    merged = []
                    for it in entry["checklist"]:
                        if not (isinstance(it, dict) and isinstance(it.get("id"), str) and isinstance(it.get("title"), str)):
                            continue  # entrada dañada: se ignora
                        base = code_items.get(it["id"])
                        # Tarea por defecto: metadata del código + estado guardado. Tarea agregada: se conserva tal cual.
                        merged.append({**base, "done": bool(it.get("done"))} if base else it)
                    present = {m["id"] for m in merged}
                    seen = set(entry.get("checklist_seen_ids") or [])
                    for cid, base in code_items.items():
                        if cid not in seen and cid not in present:
                            merged.append(base)  # tarea nueva agregada al código después del último guardado
                    proj["checklist"] = merged
                else:  # snapshot antiguo: solo estados de las tareas por defecto
                    done_map = entry.get("checklist_done") or {}
                    for it in proj.get("checklist", []):
                        if it.get("id") in done_map:
                            it["done"] = bool(done_map[it["id"]])
        _last_saved_at = row[1]
        log.info(f"💾 Estado restaurado desde {DB_PATH.name} (guardado {row[1]}).")
    except Exception as exc:  # DB corrupta o ilegible: no tumbar el servidor
        log.warning(f"⚠️  No se pudo restaurar el estado ({exc!r}); se usa el estado por defecto.")
        # Aparta el archivo dañado (se conserva para inspección) para que se cree uno nuevo y el guardado se recupere
        try:
            aside = DB_PATH.with_name(f"{DB_PATH.name}.corrupt-{int(time.time())}")
            DB_PATH.rename(aside)
            log.warning(f"⚠️  Archivo dañado apartado como {aside.name}")
        except Exception as exc2:
            log.warning(f"⚠️  No se pudo apartar el archivo dañado: {exc2!r}")

def mark_dirty() -> None:
    global _dirty
    _dirty = True

async def flush_state(force: bool = False) -> None:
    global _dirty, _last_saved_at
    if not (_dirty or force):
        return
    _dirty = False
    try:
        text = json.dumps(_build_snapshot(), ensure_ascii=False)  # instantánea consistente (en el hilo del loop)
        await asyncio.to_thread(_write_snapshot, text)
        _last_saved_at = datetime.now().isoformat(timespec="seconds")
    except Exception as exc:
        _dirty = True  # reintentar en el próximo ciclo
        log.warning(f"⚠️  Error guardando el estado: {exc!r}")

async def _persist_loop() -> None:
    while True:
        await asyncio.sleep(2)
        await flush_state()

load_world_state()

# --- GESTOR DE CONEXIONES WEBSOCKET ---
class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)
        # Enviar estado completo inicial
        await websocket.send_text(json.dumps({
            "type": "INITIAL_STATE",
            "data": WORLD_STATE
        }))

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast(self, message: dict):
        text = json.dumps(message)
        for connection in self.active_connections:
            try:
                await connection.send_text(text)
            except Exception:
                pass

manager = ConnectionManager()

def normalize_project_id(pid: str) -> str:
    if not pid:
        return ""
    p = pid.strip().upper()
    if p == "CHATBOTDAVYMAT":
        return "DAVYMAT"
    return p

# --- RUTAS DE API ---
@app.get("/api/v1/persistence")
async def persistence_status():
    exists = DB_PATH.exists()
    return {
        "db_file": DB_PATH.name,
        "durable_storage_configured": DURABLE_STORAGE,
        "exists": exists,
        "size_bytes": DB_PATH.stat().st_size if exists else 0,
        "last_saved_at": _last_saved_at,
        "unsaved_changes": _dirty,
    }

@app.get("/api/v1/state")
async def get_state():
    return WORLD_STATE

@app.get("/api/v1/projects")
async def get_projects():
    return list(WORLD_STATE["projects"].values())

@app.post("/api/v1/projects/{project_id}/checklist/toggle")
async def toggle_checklist_item(project_id: str, payload: ChecklistTogglePayload):
    proj_id = normalize_project_id(project_id)
    if proj_id not in WORLD_STATE["projects"]:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")
    
    proj = WORLD_STATE["projects"][proj_id]
    item_found = None
    for item in proj.get("checklist", []):
        if item["id"] == payload.task_id:
            if payload.done is not None:
                item["done"] = payload.done
            else:
                item["done"] = not item["done"]
            item_found = item
            break
            
    if not item_found:
        raise HTTPException(status_code=404, detail="Tarea no encontrada en checklist")

    status_icon = "✅ Completada" if item_found["done"] else "⏳ Pendiente"
    agent_name = proj["agents"][0]["name"] if proj.get("agents") else proj_id
    
    log_entry = {
        "time": datetime.now().strftime("%H:%M:%S"),
        "text": f"📋 [{agent_name}] Check '{item_found['title']}': {status_icon}",
        "type": "success" if item_found["done"] else "info",
        "tokens": 0
    }
    proj["logs"].insert(0, log_entry)
    if len(proj["logs"]) > 25:
        proj["logs"].pop()

    # Si se completó, poner temporalmente al agente a festejar
    new_agent_status = "celebrating" if item_found["done"] else "working"
    if proj.get("agents"):
        proj["agents"][0]["status"] = new_agent_status
        proj["agents"][0]["bubble"] = f"¡Hito {'completado' if item_found['done'] else 'en progreso'}! 🎯"
        proj["agents"][0]["bubble_time"] = time.time()

    mark_dirty()
    await manager.broadcast({
        "type": "CHECKLIST_UPDATED",
        "project_id": proj_id,
        "task_id": payload.task_id,
        "item": item_found,
        "project_state": proj,
        "log": log_entry
    })

    return {"status": "ok", "item": item_found, "project": proj_id}

def _push_log(proj: dict, text: str, kind: str = "info") -> dict:
    entry = {"time": datetime.now().strftime("%H:%M:%S"), "text": text, "type": kind, "tokens": 0}
    proj["logs"].insert(0, entry)
    if len(proj["logs"]) > 25:
        proj["logs"].pop()
    return entry

@app.post("/api/v1/projects/{project_id}/checklist/add")
async def add_checklist_item(project_id: str, payload: ChecklistAddPayload):
    proj_id = normalize_project_id(project_id)
    if proj_id not in WORLD_STATE["projects"]:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="El título no puede estar vacío")

    proj = WORLD_STATE["projects"][proj_id]
    checklist = proj.setdefault("checklist", [])
    if len(checklist) >= MAX_CHECKLIST_ITEMS:
        raise HTTPException(status_code=409, detail=f"Límite de {MAX_CHECKLIST_ITEMS} tareas por proyecto")

    existing = {it.get("id") for it in checklist}
    item_id = f"t_{uuid.uuid4().hex[:8]}"
    while item_id in existing:
        item_id = f"t_{uuid.uuid4().hex[:8]}"
    item = {"id": item_id, "title": title, "done": False, "category": (payload.category or "").strip() or "Tarea"}
    if proj_id == "DAVYMAT" and payload.submodule:
        item["submodule"] = payload.submodule
    checklist.append(item)

    log_entry = _push_log(proj, f"➕ Tarea agregada: '{title}'", "info")
    mark_dirty()
    await manager.broadcast({"type": "CHECKLIST_CHANGED", "action": "added", "project_id": proj_id,
                             "item": item, "project_state": proj, "log": log_entry})
    return {"status": "ok", "item": item, "project": proj_id}

@app.delete("/api/v1/projects/{project_id}/checklist/{task_id}")
async def delete_checklist_item(project_id: str, task_id: str):
    proj_id = normalize_project_id(project_id)
    if proj_id not in WORLD_STATE["projects"]:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")
    proj = WORLD_STATE["projects"][proj_id]
    checklist = proj.get("checklist", [])
    idx = next((i for i, it in enumerate(checklist) if it.get("id") == task_id), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Tarea no encontrada en checklist")
    item = checklist.pop(idx)

    log_entry = _push_log(proj, f"🗑 Tarea eliminada: '{item.get('title', task_id)}'", "info")
    mark_dirty()
    await manager.broadcast({"type": "CHECKLIST_CHANGED", "action": "removed", "project_id": proj_id,
                             "item": item, "project_state": proj, "log": log_entry})
    return {"status": "ok", "removed": item, "project": proj_id}

@app.post("/api/v1/event")
async def receive_event(event: EventPayload):
    proj_id = normalize_project_id(event.project_id)
    if proj_id not in WORLD_STATE["projects"]:
        island_count = len(WORLD_STATE["projects"])
        WORLD_STATE["projects"][proj_id] = {
            "id": proj_id,
            "name": proj_id,
            "theme": "generic_hub",
            "stage": "En Desarrollo",
            "badge": "Agente Descentralizado",
            "railway_url": "",
            "status": "idle",
            "tokens_today": 0,
            "cost_today": 0.0,
            "messages_today": 0,
            "island": {
                "x": (island_count - 1) * 8 - 4,
                "z": 7,
                "color": "#f59e0b"
            },
            "agents": [
                {
                    "id": event.agent_id or f"{proj_id.lower()}_bot",
                    "name": event.agent_id or "Frijolito Agente",
                    "role": "Trabajador",
                    "avatar": "worker_bean",
                    "status": event.status,
                    "mood": "Operativo",
                    "current_task": event.message,
                    "bubble": event.message,
                    "bubble_time": time.time()
                }
            ],
            "checklist": [],
            "logs": [],
            "pending_orders": []
        }

    proj = WORLD_STATE["projects"][proj_id]
    proj["status"] = event.status

    target_agent = None
    if proj["agents"]:
        if event.agent_id:
            for ag in proj["agents"]:
                if ag["id"] == event.agent_id:
                    target_agent = ag
                    break
        if not target_agent:
            target_agent = proj["agents"][0]
        
        target_agent["status"] = event.status
        target_agent["current_task"] = event.message
        target_agent["bubble"] = event.message
        target_agent["bubble_time"] = time.time()
        if event.status == "error":
            target_agent["mood"] = "¡En pánico por fallo!"
        elif event.status == "celebrating":
            target_agent["mood"] = "¡Celebrando éxito!"
        elif event.status == "working":
            target_agent["mood"] = "En plena faena"
        else:
            target_agent["mood"] = "Tranquilo"

    tokens_added = 0
    cost_added = 0.0
    if event.tokens:
        tokens_added = event.tokens.total or (event.tokens.prompt + event.tokens.candidates)
        cost_added = event.tokens.cost or (tokens_added * 0.00000035)
        proj["tokens_today"] += tokens_added
        proj["cost_today"] += cost_added
        WORLD_STATE["summary"]["total_tokens_today"] += tokens_added
        WORLD_STATE["summary"]["total_cost_today_usd"] += round(cost_added, 6)

    if event.increment_messages > 0:
        proj["messages_today"] += event.increment_messages
        WORLD_STATE["summary"]["total_messages_today"] += event.increment_messages

    log_entry = {
        "time": datetime.now().strftime("%H:%M:%S"),
        "text": f"[{target_agent['name'] if target_agent else proj_id}] {event.message}",
        "type": "error" if event.status == "error" else ("success" if event.status == "celebrating" else "info"),
        "tokens": tokens_added
    }
    proj["logs"].insert(0, log_entry)
    if len(proj["logs"]) > 25:
        proj["logs"].pop()

    mark_dirty()
    await manager.broadcast({
        "type": "EVENT",
        "project_id": proj_id,
        "agent_id": target_agent["id"] if target_agent else None,
        "status": event.status,
        "message": event.message,
        "tokens_added": tokens_added,
        "cost_added": cost_added,
        "log": log_entry,
        "summary": WORLD_STATE["summary"],
        "project_state": proj
    })

    return {"status": "ok", "project": proj_id, "tokens_processed": tokens_added}

@app.post("/api/v1/order")
async def dispatch_order(order: OrderPayload):
    proj_id = normalize_project_id(order.project_id)
    if proj_id not in WORLD_STATE["projects"]:
        raise HTTPException(status_code=404, detail="Proyecto no registrado")

    order_record = {
        "order_id": f"ord_{int(time.time()*1000)}",
        "command": order.command,
        "params": order.params or {},
        "created_at": datetime.now().strftime("%H:%M:%S"),
        "status": "dispatched"
    }

    proj = WORLD_STATE["projects"][proj_id]
    proj["pending_orders"].append(order_record)

    log_entry = {
        "time": datetime.now().strftime("%H:%M:%S"),
        "text": f"🕹 Orden enviada desde el Mando a {proj_id}: '{order.command}'",
        "type": "order",
        "tokens": 0
    }
    proj["logs"].insert(0, log_entry)

    mark_dirty()
    await manager.broadcast({
        "type": "ORDER_DISPATCHED",
        "project_id": proj_id,
        "agent_id": order.agent_id,
        "order": order_record,
        "log": log_entry
    })

    return {"status": "order_dispatched", "order": order_record}

def _find_order(proj: dict, order_id: Optional[str]) -> Optional[dict]:
    for o in proj.get("orders", []):
        if o.get("order_id") == order_id:
            return o
    return None

MAX_ORDER_HISTORY = 100  # historial de órdenes por proyecto (en memoria)

@app.post("/api/v1/dispatch-order")
async def dispatch_order_v2(order: OrderPayload):
    """Recibe { project_id, command, params }, la registra en el historial
    WORLD_STATE["projects"][id]["orders"] y la deja en pending_orders para que
    el worker del proyecto la recoja con GET /api/v1/orders/{project_id}.
    "confirmed" significa que Railway registró la orden; no que el worker ya la ejecutó."""
    proj_id = normalize_project_id(order.project_id)
    if proj_id not in WORLD_STATE["projects"]:
        raise HTTPException(status_code=404, detail="Proyecto no registrado")
    command = (order.command or "").strip()
    if not command:
        raise HTTPException(status_code=422, detail="Comando vacío")

    proj = WORLD_STATE["projects"][proj_id]
    now = datetime.now()
    order_record = {
        "order_id": f"ord_{int(time.time()*1000)}_{uuid.uuid4().hex[:4]}",
        "command": command,
        "params": order.params or {},
        "agent_id": order.agent_id,
        "created_at": now.strftime("%H:%M:%S"),
        "status": "confirmed"
    }

    history = proj.setdefault("orders", [])
    history.insert(0, order_record)
    del history[MAX_ORDER_HISTORY:]
    proj["pending_orders"].append(dict(order_record, status="dispatched"))

    log_entry = {
        "time": order_record["created_at"],
        "text": f"🕹 Orden '{command}' registrada para {proj_id} ({order_record['order_id']})",
        "type": "order",
        "tokens": 0
    }
    proj["logs"].insert(0, log_entry)

    mark_dirty()
    await manager.broadcast({
        "type": "ORDER_DISPATCHED",
        "project_id": proj_id,
        "agent_id": order.agent_id,
        "order": order_record,
        "log": log_entry
    })

    return {"status": "confirmed", "order": order_record}

@app.get("/api/v1/orders/{project_id}")
async def get_pending_orders(project_id: str):
    proj_id = normalize_project_id(project_id)
    if proj_id not in WORLD_STATE["projects"]:
        return {"orders": []}
    proj = WORLD_STATE["projects"][proj_id]
    orders = list(proj["pending_orders"])
    proj["pending_orders"].clear()

    # Las órdenes registradas en el historial pasan a "delivered" (el worker las recogió)
    for o in orders:
        rec = _find_order(proj, o.get("order_id"))
        if rec and rec.get("status") == "confirmed":
            rec["status"] = "delivered"
            rec["delivered_at"] = datetime.now().strftime("%H:%M:%S")
            await manager.broadcast({"type": "ORDER_UPDATED", "project_id": proj_id, "order": rec})
    mark_dirty()
    return {"orders": orders}

def _clip(value: Any, limit: int) -> Optional[str]:
    """Texto acotado: el resultado se difunde a todos los clientes y se persiste, no puede crecer sin límite."""
    if value is None:
        return None
    text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False, default=str)
    return text if len(text) <= limit else text[: limit - 1] + "…"

@app.post("/api/v1/orders/{order_id}/result")
async def report_order_result(order_id: str, payload: OrderResultPayload):
    """El worker informa el resultado de una orden: executed | failed (idempotente si repite el mismo estado)."""
    proj_id = normalize_project_id(payload.project_id)
    if proj_id not in WORLD_STATE["projects"]:
        raise HTTPException(status_code=404, detail="Proyecto no registrado")
    proj = WORLD_STATE["projects"][proj_id]
    rec = _find_order(proj, order_id)
    if not rec:
        raise HTTPException(status_code=404, detail="Orden no encontrada en el historial")

    if rec.get("status") in ("executed", "failed"):
        if rec["status"] == payload.status:
            return {"status": "already_recorded", "order": rec}  # reintento del worker: no duplicar
        raise HTTPException(status_code=409, detail=f"La orden ya está en estado '{rec['status']}'")

    rec["status"] = payload.status
    rec["finished_at"] = datetime.now().strftime("%H:%M:%S")
    rec["result"] = _clip(payload.result, 2000)
    rec["error"] = _clip(payload.error, 500)
    rec["duration_ms"] = payload.duration_ms

    ok = payload.status == "executed"
    log_entry = {
        "time": rec["finished_at"],
        "text": (f"✅ Orden '{rec['command']}' ejecutada en {proj_id}" if ok
                 else f"❌ Orden '{rec['command']}' falló en {proj_id}: {rec['error'] or 'sin detalle'}"),
        "type": "success" if ok else "error",
        "tokens": 0
    }
    proj["logs"].insert(0, log_entry)
    if len(proj["logs"]) > 25:
        proj["logs"].pop()

    mark_dirty()
    await manager.broadcast({"type": "ORDER_UPDATED", "project_id": proj_id, "order": rec, "log": log_entry})
    return {"status": payload.status, "order": rec}

# --- SIMULADOR DE EVENTOS ---
@app.post("/api/v1/simulate")
async def simulate_event(scenario: str = "chat_message"):
    if scenario == "chat_message":
        return await receive_event(EventPayload(
            project_id="DAVYMAT",
            agent_id="davy_bot",
            status="working",
            message="📲 WhatsApp entrante a DavyMat: 'Quiero cotizar repuestos para moto'.",
            increment_messages=1,
            tokens=TokenPayload(prompt=120, candidates=0, total=120, cost=0.00004)
        ))
    elif scenario == "gemini_tokens":
        return await receive_event(EventPayload(
            project_id="DAVYMAT",
            agent_id="davy_bot",
            status="celebrating",
            message="✨ Chatbot DavyMat: Gemini generó la cotización recomendando productos del E-Commerce.",
            tokens=TokenPayload(prompt=260, candidates=180, total=440, cost=0.00015)
        ))
    elif scenario == "ecommerce_order":
        return await receive_event(EventPayload(
            project_id="ECOMMERCE",
            agent_id="ecom_bot",
            status="celebrating",
            message="🛒 ¡Nueva venta cerrada desde Chatbot Davymat! $180.000 COP acreditados.",
            increment_messages=1,
            tokens=TokenPayload(prompt=90, candidates=40, total=130, cost=0.00004)
        ))
    elif scenario == "stand_event":
        return await receive_event(EventPayload(
            project_id="STAND",
            agent_id="stand_promoter",
            status="celebrating",
            message="⚽ ¡Partidazo en El Campín! 45 personas se tomaron la foto y compraron promo.",
            increment_messages=1,
            tokens=TokenPayload(prompt=0, candidates=0, total=0, cost=0.0)
        ))
    elif scenario == "sports_bet_value":
        return await receive_event(EventPayload(
            project_id="APUESTASDEPORTIVAS",
            agent_id="quant_bot",
            status="celebrating",
            message="📈 Cuota de alto valor (+EV 18%) detectada en Liga BetPlay. Alerta enviada.",
            tokens=TokenPayload(prompt=310, candidates=90, total=400, cost=0.00014)
        ))
    elif scenario == "gym_done":
        return await receive_event(EventPayload(
            project_id="CRECIMIENTO_PERSONAL",
            agent_id="coach_bean",
            status="celebrating",
            message="💪 Rutina de pecho/tríceps completada con nuevo récord de peso (PR).",
            tokens=TokenPayload(prompt=0, candidates=0, total=0, cost=0.0)
        ))
    elif scenario == "english_done":
        return await receive_event(EventPayload(
            project_id="CRECIMIENTO_PERSONAL",
            agent_id="coach_bean",
            status="celebrating",
            message="🇬🇧 ¡20 min de Listening + 10 frases practicadas con pronunciación perfecta!",
            tokens=TokenPayload(prompt=80, candidates=60, total=140, cost=0.00005)
        ))
    elif scenario == "liquidation":
        return await receive_event(EventPayload(
            project_id="FONDOVECINOSDELAMESA",
            agent_id="fondo_accountant",
            status="working",
            message="📊 Don Frijol está recalculando rendimientos del mes y liquidando cuotas.",
            increment_messages=1,
            tokens=TokenPayload(prompt=50, candidates=30, total=80, cost=0.00002)
        ))
    elif scenario == "faro_ai":
        return await receive_event(EventPayload(
            project_id="FARO_AI",
            agent_id="faro_guardian",
            status="celebrating",
            message="🏛️ El Gran Faro emite un haz de sabiduría. Todos los proyectos y agentes operando con máxima sincronía.",
            increment_messages=1,
            tokens=TokenPayload(prompt=250, candidates=150, total=400, cost=0.00012)
        ))
    else:
        return {"status": "unknown_scenario"}

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    try:
        while True:
            data = await websocket.receive_text()
            try:
                parsed = json.loads(data)
                if parsed.get("action") == "ping":
                    await websocket.send_text(json.dumps({"type": "PONG", "time": time.time()}))
            except Exception:
                pass
    except WebSocketDisconnect:
        manager.disconnect(websocket)

app.mount("/static", StaticFiles(directory="static"), name="static")

@app.get("/")
async def serve_index():
    return FileResponse("static/index.html")

if __name__ == "__main__":
    import os
    import uvicorn
    port = int(os.environ.get("PORT", 8001))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
