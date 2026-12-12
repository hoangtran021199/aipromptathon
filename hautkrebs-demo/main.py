import io
import json
import urllib.error
import urllib.request
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from PIL import Image
from transformers import pipeline

app = FastAPI()
app.mount("/static", StaticFiles(directory="static"), name="static")

LIVEAVATAR_API_KEY = "4knKQVrCBAeaoNBsH33YSaI8SVQIDtPvnk_e2IqCq0Y"
LIVEAVATAR_AVATAR_ID = "0f563214-1cb5-4dc0-a2f9-43f44e5e6b57"

COMMON_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
        " (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    ),
    "Content-Type": "application/json",
    "Accept": "application/json",
}

LABELS_DE = {
    "mel": "Melanoma (black skin cancer – suspicious)",
    "melanoma": "Melanoma (black skin cancer – suspicious)",
    "nv": "Melanocytic nevus (benign mole)",
    "melanocytic_nevi": "Melanocytic nevus (benign mole)",
    "bcc": "Basal cell carcinoma (white skin cancer – suspicious)",
    "basal_cell_carcinoma": "Basal cell carcinoma (white skin cancer – suspicious)",
    "akiec": "Actinic keratosis / Bowen's disease (precancerous – suspicious)",
    "actinic_keratoses": (
        "Actinic keratosis / Bowen's disease (precancerous – suspicious)"
    ),
    "bkl": "Benign keratosis (benign skin change)",
    "benign_keratosis-like_lesions": (
        "Benign keratosis (benign skin change)"
    ),
    "df": "Dermatofibroma (benign skin nodule)",
    "dermatofibroma": "Dermatofibroma (benign skin nodule)",
    "vasc": "Vascular lesion (benign vascular change)",
    "vascular_lesions": "Vascular lesion (benign vascular change)",
}

SUSPICIOUS_CLASSES = {
    "mel",
    "melanoma",
    "bcc",
    "basal_cell_carcinoma",
    "akiec",
    "actinic_keratoses",
}

classifier = pipeline(
    "image-classification", model="Anwarkh1/Skin_Cancer-Image_Classification"
)


@app.get("/")
async def read_index():
  return FileResponse("static/index.html")


@app.post("/api/avatar-session")
async def create_avatar_session():
  token_url = "https://api.liveavatar.com/v1/sessions/token"
  payload = json.dumps(
      {"mode": "LITE", "avatar_id": LIVEAVATAR_AVATAR_ID}
  ).encode("utf-8")

  req_token = urllib.request.Request(
      token_url,
      data=payload,
      headers={**COMMON_HEADERS, "X-API-KEY": LIVEAVATAR_API_KEY},
      method="POST",
  )
  try:
    with urllib.request.urlopen(req_token, timeout=15) as resp:
      token_res = json.loads(resp.read().decode("utf-8"))
  except urllib.error.HTTPError as e:
    raise HTTPException(
        status_code=e.code, detail=e.read().decode("utf-8", errors="ignore")
    )

  session_token = token_res.get("data", token_res).get("session_token")
  if not session_token:
    raise HTTPException(
        status_code=500, detail=f"Kein session_token: {token_res}"
    )

  start_url = "https://api.liveavatar.com/v1/sessions/start"
  req_start = urllib.request.Request(
      start_url,
      data=b"{}",
      headers={**COMMON_HEADERS, "Authorization": f"Bearer {session_token}"},
      method="POST",
  )
  try:
    with urllib.request.urlopen(req_start, timeout=15) as resp:
      return json.loads(resp.read().decode("utf-8"))
  except urllib.error.HTTPError as e:
    raise HTTPException(
        status_code=e.code, detail=e.read().decode("utf-8", errors="ignore")
    )


@app.post("/predict")
async def predict(file: UploadFile = File(...)):
  image_bytes = await file.read()
  image = Image.open(io.BytesIO(image_bytes)).convert("RGB")
  results = classifier(image)

  formatted_results = []
  for res in results[:3]:
    raw_label = res["label"]
    key = raw_label.lower()
    formatted_results.append({
        "code": raw_label,
        "label": LABELS_DE.get(key, raw_label),
        "confidence": round(res["score"] * 100, 2),
        "is_suspicious": key in SUSPICIOUS_CLASSES,
    })

  top_hit = formatted_results[0]
  return {
      "predictions": formatted_results,
      "needs_doctor": top_hit["is_suspicious"] or top_hit["confidence"] < 50.0,
      "low_confidence": top_hit["confidence"] < 50.0,
  }