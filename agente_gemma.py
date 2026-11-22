import json
import os
import subprocess
import requests

OLLAMA_URL = "http://localhost:11434/api/chat"
MODELO = "gemma4:e2b-it-qat"
CARPETA_SEGURA = os.path.abspath("./espacio_agente")
os.makedirs(CARPETA_SEGURA, exist_ok=True)

# 1. Definición de herramientas que Gemma 4 tiene permiso de solicitar
HERRAMIENTAS = [
    {
        "type": "function",
        "function": {
            "name": "ejecutar_comando",
            "description": "Ejecuta un comando en la terminal del sistema operativo.",
            "parameters": {
                "type": "object",
                "properties": {
                    "comando": {"type": "string", "description": "Comando de shell a ejecutar"}
                },
                "required": ["comando"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "escribir_archivo",
            "description": "Crea o sobrescribe un archivo dentro de la carpeta segura.",
            "parameters": {
                "type": "object",
                "properties": {
                    "nombre": {"type": "string", "description": "Nombre del archivo (ej. notas.txt)"},
                    "contenido": {"type": "string", "description": "Texto a guardar"}
                },
                "required": ["nombre", "contenido"]
            }
        }
    }
]

# 2. Ejecución real con barrera de permisos
def procesar_herramienta(nombre_fn, args):
    if nombre_fn == "ejecutar_comando":
        cmd = args.get("comando", "")
        permiso = input(f"\n[PERMISO REQUERIDO] Ejecutar comando: '{cmd}'? (s/n): ")
        if permiso.lower() != "s":
            return "Acción denegada por el usuario."
        res = subprocess.run(cmd, shell=True, capture_output=True, text=True)
        return res.stdout or res.stderr or "Comando ejecutado sin salida."

    elif nombre_fn == "escribir_archivo":
        ruta = os.path.abspath(os.path.join(CARPETA_SEGURA, args.get("nombre", "salida.txt")))
        if not ruta.startswith(CARPETA_SEGURA):
            return "Error: Acceso denegado fuera de la carpeta segura."
        with open(ruta, "w", encoding="utf-8") as f:
            f.write(args.get("contenido", ""))
        return f"Archivo guardado en {ruta}"

    return "Herramienta no reconocida."

# 3. Bucle principal de conversación
mensajes = [
    {"role": "system", "content": "Eres un asistente local con acceso a herramientas del PC. Usa las herramientas disponibles cuando el usuario pida acciones en el sistema."}
]

while True:
    orden = input("\nTú: ")
    if orden.lower() in ["salir", "exit"]:
        break
    mensajes.append({"role": "user", "content": orden})

    payload = {
        "model": MODELO,
        "messages": mensajes,
        "tools": HERRAMIENTAS,
        "stream": False,
        "options": {"num_ctx": 2048}  # Mantiene bajo el uso de RAM/VRAM
    }

    respuesta = requests.post(OLLAMA_URL, json=payload).json()
    msg = respuesta.get("message", {})
    mensajes.append(msg)

    if msg.get("tool_calls"):
        for llamada in msg["tool_calls"]:
            fn = llamada["function"]["name"]
            args = llamada["function"]["arguments"]
            resultado = procesar_herramienta(fn, args)
            mensajes.append({"role": "tool", "content": str(resultado)})

        # Segunda llamada para que Gemma formule la respuesta final con el resultado
        final = requests.post(OLLAMA_URL, json={"model": MODELO, "messages": mensajes, "stream": False, "options": {"num_ctx": 2048}}).json()
        print(f"\nGemma 4: {final['message']['content']}")
    else:
        print(f"\nGemma 4: {msg.get('content', '')}")