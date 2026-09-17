# ⚔️ PROYECTSWORD - Centro de Mando Gamer & Telemetría

Bienvenido a **PROYECTSWORD**: Un panel de control y monitoreo interactivo en 3D para tus agentes de Inteligencia Artificial y microservicios, combinando la vista estratégica de **Age of Empires**, el comportamiento e interacción de **The Sims**, y la estética divertida de **Fall Guys**.

---

## 🚀 Cómo Iniciar en Local

1. Abre una terminal en la carpeta del proyecto:
   ```bash
   cd /home/punkyhomeuser/Escritorio/proyectos/PROYECTSWORD
   ```

2. Activa el entorno virtual e inicia el servidor:
   ```bash
   ./venv/bin/uvicorn main:app --reload --host 0.0.0.0 --port 8001
   ```

3. Abre en tu navegador web preferido:
   👉 **http://localhost:8001**

---

## 🎮 Controles y Dinámica del Juego

- **Click Izquierdo sobre un Frijolito o Isla:** Selecciona la unidad, despliega el anillo dorado de selección estilo Age of Empires y abre la tarjeta de inspección estilo The Sims.
- **Click Izquierdo + Arrastre:** Rota libremente el ángulo y perspectiva de la cámara 3D.
- **Rueda del Ratón:** Zoom in / Zoom out.
- **Click Derecho + Arrastre:** Desplazamiento (Pan) por el mapa.
- **Botones de Simulación en el HUD Superior:**
  - `📲 Test WhatsApp`: Simula un mensaje entrante en Chatbot Davymat.
  - `✨ Test Gemini`: Simula la generación de respuesta por IA con partículas y consumo de tokens.
  - `📊 Test Balance`: Simula el procesamiento de liquidación en Fondo Vecinos de la Mesa.
  - `💥 Test Fallo`: Simula un error 500 con el gracioso tropiezo de Fall Guys.
  - `🎉 Test Éxito`: Salto triunfal con confeti y celebración.

---

## 📡 Cómo Conectar tus Proyectos (Railway o Local)

Solo copia el archivo `sdk/command_sword.py` a tus proyectos existentes:

```python
from sdk.command_sword import SwordClient

# Conectar al centro de mando
sword = SwordClient(
    project_id="CHATBOTDAVYMAT",
    hub_url="http://localhost:8000" # O tu URL pública de Railway
)

# 1. Reportar tokens consumidos por Gemini en tiempo real:
sword.report_tokens(
    prompt_tokens=response.usage_metadata.prompt_token_count,
    candidate_tokens=response.usage_metadata.candidates_token_count,
    message="Respuesta inteligente generada"
)

# 2. Notificar errores:
sword.report_error("Error de conexión con WhatsApp API")

# 3. Escuchar órdenes enviadas desde el juego:
@sword.on_order("restart")
def reiniciar_servicio(params):
    print("Orden recibida desde el Centro de Mando: Reiniciando...")
```

---

## ☁️ Despliegue en Railway (100% Gratuito / Incluido en tu Plan)

Este proyecto incluye todo lo necesario para desplegarse con un solo click en Railway:
- `requirements.txt` ya configurado.
- `main.py` listo para escuchar en la variable de entorno `$PORT` si se requiere.
- Sin dependencias de Node.js pesadas ni compilaciones complejas.
