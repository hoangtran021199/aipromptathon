"""
NeverSick – local demo server for the live AI first assessment (triage)
=========================================================================

What it does
  1. Serves the website on http://localhost:8080 (like `python -m http.server`).
  2. Forwards chat messages from the browser to Ollama on this laptop
     (http://localhost:11434) and streams the answer back word by word.
  3. Adds the system prompt (local-ai/system_prompt.txt) on the server side,
     so the rules can't be changed from the browser.
  4. Removes the model's hidden reasoning (see below) before anything
     reaches the browser.

Why a small proxy instead of letting the browser call Ollama directly?
  - Same address for site and API → no CORS settings, no OLLAMA_ORIGINS
    environment variable, no Ollama restart needed.
  - Only Python's standard library → nothing to install.
  - The system prompt and the reasoning filter stay out of the browser.

Hidden reasoning ("thinking")
  MedGemma 1.5 writes its reasoning first, between the special markers
  <unused94>thought … <unused95>, and only then the answer. That reasoning
  may contain guesses about possible illnesses, and the assistant must not
  give diagnoses. So the server NEVER forwards it: the browser only gets a
  progress counter while the model is thinking.
  (MedGemma v1 normally answers without this step, which is why it is faster.)

Privacy
  - Listens on 127.0.0.1 only → not reachable from other computers.
  - Chat content is never written to disk or printed to the console.
    Ollama itself runs locally; nothing leaves this computer.

Start:   python local-ai/server.py
         (other model:  set NEVERSICK_MODEL=medgemma1.5  before starting)
Stop:    Ctrl + C
"""

import json
import os
import re
import socket
import sys
import threading
import urllib.error
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

# ----- Settings (change here if needed) ---------------------------------
HOST = "127.0.0.1"                       # only this computer (IPv6 ::1 is added in main())
PORT = int(os.environ.get("PORT", 8080))
OLLAMA_URL = os.environ.get("OLLAMA_URL", "http://localhost:11434")
MODEL = os.environ.get("NEVERSICK_MODEL", "medgemma:4b")
KEEP_ALIVE = "30m"                       # keep the model in memory between messages
MODEL_OPTIONS = {
    "temperature": 0.3,                  # low = calmer, more consistent answers
    "num_ctx": 4096,                     # context window: enough for a short chat, saves RAM
    "num_predict": 1500,                 # hard cap on the length of one reply (incl. reasoning)
}
MAX_MESSAGES = 30                        # limit the chat length sent to the model
MAX_CHARS_PER_MESSAGE = 2000

QUESTION_ROUNDS = 2   # the AI asks questions in its first 2 replies, then gives the assessment

# ----- Safety check in CODE (not left to the AI) ---------------------------
# A small 4B model sometimes misjudges emergencies (in our tests it rated clear
# stroke signs as "urgent"). So red flags are detected here with simple word
# matching, and the server answers "call 112" immediately, without the model.
RED_FLAGS = {
    "chest pain or pressure": ["chest pain", "chest pressure", "pain in my chest", "pressure in my chest", "tight chest", "brustschmerz", "druck auf der brust"],
    "severe breathing problems": ["can't breathe", "cannot breathe", "can not breathe", "struggling to breathe", "difficulty breathing", "hard to breathe", "choking", "atemnot", "keine luft"],
    "possible stroke signs": ["slurred", "face drooping", "drooping face", "face is drooping", "can't lift", "cannot lift", "can't move my arm", "can't move his arm", "can't move her arm", "numb on one side", "one side of the face", "trouble speaking", "can't speak", "cannot speak", "sudden confusion", "lähmung", "hängender mundwinkel"],
    "fainting or unconsciousness": ["unconscious", "passed out", "fainted", "won't wake", "not waking up", "hard to wake", "bewusstlos", "ohnmächtig"],
    "heavy bleeding": ["heavy bleeding", "bleeding heavily", "won't stop bleeding", "bleeding a lot", "vomiting blood", "coughing up blood", "starke blutung"],
    "severe allergic reaction": ["throat is swelling", "swollen throat", "throat swelling", "swollen lips", "lips are swelling", "face is swelling", "anaphylaxis", "anaphylactic"],
    "seizure": ["seizure", "convulsion", "krampfanfall"],
    "thoughts of suicide or self-harm": ["suicide", "suicidal", "kill myself", "end my life", "harm myself", "hurt myself", "self-harm", "self harm", "don't want to live", "suizid", "umbringen"],
}
CRISIS_FLAG = "thoughts of suicide or self-harm"


def find_red_flags(text):
    t = text.lower().replace("’", "'")
    return [name for name, words in RED_FLAGS.items() if any(w in t for w in words)]


def emergency_reply(flags, patient_text):
    """Fixed EMERGENCY answer used when the safety check finds a red flag."""
    words = patient_text.strip().replace("\n", " ")
    words = words if len(words) <= 160 else words[:157] + "…"
    reply = (
        "URGENCY: EMERGENCY\n"
        "What to do now: Please call 112 now. Don't wait, and don't drive yourself. "
        "Stay with the person and follow the instructions of the emergency service.\n"
    )
    if CRISIS_FLAG in flags:
        reply += "You are not alone. You can also talk to someone at the TelefonSeelsorge: 0800 111 0 111 (free, 24/7).\n"
    reply += (
        "\nSUMMARY FOR THE DOCTOR\n"
        f'- Patient\'s words: "{words}"\n'
        f"- Red flags: {', '.join(flags)}\n"
        "- Urgency: EMERGENCY (detected by the safety check)\n"
    )
    return reply


# Instructions added (invisibly) to the patient's latest message, depending on the step.
# A small model follows narrow, concrete instructions much better than general rules,
# so each question round gets its own short list of topics.
QUESTION_TOPICS = [
    "how long they have had the symptoms, and how severe they are on a scale from 1 to 10",
    "their age group (child, adult or over 75), whether they have a fever, and whether they are "
    "pregnant or have a long-term illness",
]


def instruction_ask(round_index):
    topics = QUESTION_TOPICS[min(round_index, len(QUESTION_TOPICS) - 1)]
    return (
        "[Instruction for Nova: Do NOT give an urgency level or summary yet. Write 1 short sentence that "
        f"shows understanding. Then ask about: {topics}. Skip anything the patient already told you. "
        "Use a numbered list with at most 3 short questions. Maximum 60 words.]"
    )


INSTRUCTION_ASSESS = (
    "[Instruction for Nova: Now give the assessment. Use ONLY facts the patient said and copy numbers "
    "exactly as the patient wrote them; write \"not reported\" for anything unknown. Use exactly this format:\n"
    "URGENCY: EMERGENCY or URGENT or REGULAR\n"
    "What to do now: (1 or 2 short sentences, no medication)\n\n"
    "SUMMARY FOR THE DOCTOR\n"
    "- Main symptoms:\n- Duration:\n- Severity:\n- Age group:\n- Red flags:\n"
    "- Other relevant information:\n- Urgency:\n"
    "- Suggested specialist referral: (only if clearly relevant, e.g. dermatology; otherwise: none, family doctor first)]"
)
DISCLAIMER = "\n\nThis is a demo for a student project and not medical advice. If you feel worse, call 116 117, or 112 in an emergency."

THINK_OPEN, THINK_CLOSE = "<unused94>", "<unused95>"
# Special tokens of the Gemma chat format; removed from user text so nobody can fake a turn
CONTROL_TOKENS = re.compile(r"<(?:start_of_turn|end_of_turn|unused\d+|bos|eos)>")

HERE = os.path.dirname(os.path.abspath(__file__))
SITE_DIR = os.path.dirname(HERE)         # the project root (one level up)
PROMPT_FILE = os.path.join(HERE, "system_prompt.txt")


def load_system_prompt():
    """Read the prompt on every chat, so edits apply without a restart."""
    with open(PROMPT_FILE, encoding="utf-8") as f:
        return f.read().strip()


def ollama_request(path, payload=None, timeout=5):
    """Send a request to Ollama and return the open response."""
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    req = urllib.request.Request(
        OLLAMA_URL + path, data=data,
        headers={"Content-Type": "application/json"},
        method="POST" if data else "GET",
    )
    return urllib.request.urlopen(req, timeout=timeout)


class ReasoningFilter:
    """Splits the model's output into hidden reasoning and visible answer.

    feed(piece) returns a list of events for the browser:
      {"phase": "thinking", "tokens": n}   progress only (every 10 tokens)
      {"phase": "answer", "text": "…"}     visible text
    """

    def __init__(self):
        self.state = "start"   # start → (thinking →) answer
        self.buffer = ""
        self.tokens = 0

    def feed(self, piece):
        events = []
        if self.state == "start":
            self.buffer += piece
            head = self.buffer.lstrip()
            if head.startswith(THINK_OPEN):
                self.state, self.buffer = "thinking", head[len(THINK_OPEN):]
                piece = ""  # already in the buffer
            elif THINK_OPEN.startswith(head):
                return events  # could still become the marker: wait for more text
            else:
                self.state, piece, self.buffer = "answer", self.buffer, ""

        if self.state == "thinking":
            self.buffer += piece
            self.tokens += 1
            if THINK_CLOSE in self.buffer:
                piece = self.buffer.split(THINK_CLOSE, 1)[1]
                self.state, self.buffer = "answer", ""
            else:
                if self.tokens % 10 == 0:
                    events.append({"phase": "thinking", "tokens": self.tokens})
                return events

        text = CONTROL_TOKENS.sub("", piece)
        if text:
            events.append({"phase": "answer", "text": text})
        return events

    def flush(self):
        """At the end: release text that was held back while waiting for a marker."""
        if self.state == "start" and self.buffer.strip():
            self.state = "answer"
            text = CONTROL_TOKENS.sub("", self.buffer)
            return [{"phase": "answer", "text": text}] if text else []
        return []


class StopAtMarkers:
    """Passes answer text through until one of the markers appears, then stops.
    A short tail is held back, so a marker split across two pieces is still caught."""

    def __init__(self, markers):
        self.markers = markers
        self.hold = max(len(m) for m in markers)
        self.tail = ""
        self.stopped = False

    def feed(self, event):
        if self.stopped:
            return []
        if event.get("phase") != "answer":
            return [event]
        self.tail += event["text"]
        cut = min((i for i in (self.tail.upper().find(m) for m in self.markers) if i >= 0), default=-1)
        if cut >= 0:
            self.stopped = True
            text, self.tail = self.tail[:cut].rstrip(), ""
            return [{"phase": "answer", "text": text}] if text else []
        if len(self.tail) > self.hold:
            text, self.tail = self.tail[:-self.hold], self.tail[-self.hold:]
            return [{"phase": "answer", "text": text}]
        return []

    def flush(self):
        text, self.tail = ("" if self.stopped else self.tail), ""
        return [{"phase": "answer", "text": text}] if text else []


class Handler(SimpleHTTPRequestHandler):
    # ---- always fresh files: browsers must re-check every file on each visit ----
    # Without this, a browser may keep using an old cached CSS/JS file after you
    # edit the site, so changes seem to "not show up". (Unchanged files are still
    # answered quickly with "304 Not Modified".)
    def end_headers(self):
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    # ---- quiet logging: never print API requests (they relate to chats) ----
    def log_message(self, fmt, *args):
        if not self.path.startswith("/api/"):
            sys.stderr.write("[site] " + (fmt % args) + "\n")

    def send_json(self, status, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    # ---- GET /api/local-ai/status → is Ollama running, is the model there? ----
    def do_GET(self):
        if self.path == "/api/local-ai/status":
            try:
                with ollama_request("/api/tags", timeout=3) as r:
                    names = [m.get("name", "") for m in json.load(r).get("models", [])]
                base = MODEL.split(":")[0]
                installed = any(n == MODEL or (":" not in MODEL and n.startswith(base + ":")) for n in names)
                return self.send_json(200, {"ollama": True, "model": MODEL, "installed": installed})
            except (urllib.error.URLError, OSError, ValueError):
                return self.send_json(200, {"ollama": False, "model": MODEL, "installed": False})
        return super().do_GET()  # normal website files

    def do_POST(self):
        # ---- POST /api/local-ai/warmup → load the model into memory early ----
        if self.path == "/api/local-ai/warmup":
            try:
                # A request without a prompt makes Ollama load the model (20–60 s on CPU)
                with ollama_request("/api/generate", {"model": MODEL, "keep_alive": KEEP_ALIVE}, timeout=180) as r:
                    r.read()
                return self.send_json(200, {"ok": True})
            except (urllib.error.URLError, OSError) as e:
                return self.send_json(502, {"ok": False, "error": str(e)})

        # ---- POST /api/local-ai/chat → stream the visible answer ----
        if self.path == "/api/local-ai/chat":
            try:
                length = int(self.headers.get("Content-Length", 0))
                incoming = json.loads(self.rfile.read(length) or b"{}")
            except ValueError:
                return self.send_json(400, {"error": "invalid JSON"})

            # Only accept plain user/assistant messages; the system prompt is added here
            messages = []
            for m in incoming.get("messages", [])[-MAX_MESSAGES:]:
                if m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str):
                    text = CONTROL_TOKENS.sub("", m["content"][:MAX_CHARS_PER_MESSAGE]).strip()
                    if text:
                        messages.append({"role": m["role"], "content": text})
            if not messages or messages[0]["role"] != "user" or messages[-1]["role"] != "user":
                return self.send_json(400, {"error": "the chat must start and end with a user message"})

            # The browser gets one small JSON object per line:
            #   {"phase": "thinking", "tokens": 40}  {"phase": "answer", "text": "…"}
            #   {"done": true}  or  {"error": "…"}
            self.send_response(200)
            self.send_header("Content-Type", "application/x-ndjson")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()

            def emit(obj):
                self.wfile.write((json.dumps(obj) + "\n").encode("utf-8"))
                self.wfile.flush()

            try:
                # 1. Safety check first: red flag → fixed "call 112" answer, no AI involved
                flags = find_red_flags(messages[-1]["content"])
                if flags:
                    emit({"phase": "answer", "text": emergency_reply(flags, messages[-1]["content"]) + DISCLAIMER})
                    emit({"done": True})
                    return

                # 2. Which step are we in? First ask questions, then assess.
                user_turns = sum(1 for m in messages if m["role"] == "user")
                assessing = user_turns > QUESTION_ROUNDS
                messages[-1] = {"role": "user", "content": messages[-1]["content"] + "\n\n" +
                                (INSTRUCTION_ASSESS if assessing else instruction_ask(user_turns - 1))}

                payload = {
                    "model": MODEL,
                    "messages": [{"role": "system", "content": load_system_prompt()}] + messages,
                    "stream": True,
                    "keep_alive": KEEP_ALIVE,
                    "options": MODEL_OPTIONS,
                }

                # 3. Stream the answer. Cut the text off if the model repeats our hidden
                #    instruction, or (while asking questions) starts an assessment anyway.
                filt = ReasoningFilter()
                markers = ["[INSTRUCTION"] + ([] if assessing else ["URGENCY", "SUMMARY FOR THE DOCTOR"])
                guard = StopAtMarkers(markers)
                emit({"phase": "thinking", "tokens": 0})  # tells the browser the model has started
                with ollama_request("/api/chat", payload, timeout=300) as upstream:
                    for line in upstream:
                        if not line.strip():
                            continue
                        data = json.loads(line)
                        if data.get("error"):
                            raise RuntimeError(data["error"])
                        for event in filt.feed(data.get("message", {}).get("content", "")):
                            for out in (guard.feed(event) if guard else [event]):
                                emit(out)
                        if guard and guard.stopped:
                            break  # closing the connection makes Ollama stop generating
                for event in filt.flush():
                    for out in (guard.feed(event) if guard else [event]):
                        emit(out)
                if guard:
                    for out in guard.flush():
                        emit(out)
                if filt.state == "thinking":
                    emit({"error": "The AI ran out of time while thinking. Please try again."})
                else:
                    if assessing:
                        emit({"phase": "answer", "text": DISCLAIMER})
                    emit({"done": True})
            except (BrokenPipeError, ConnectionResetError):
                pass  # the user pressed "Stop" or closed the page
            except (urllib.error.URLError, OSError, RuntimeError, ValueError) as e:
                try:
                    emit({"error": "Local AI error: " + str(e)})
                except OSError:
                    pass
            return

        self.send_json(404, {"error": "not found"})


class LocalServer(ThreadingHTTPServer):
    # Don't silently share the port with another program (Windows allows that by
    # default, and then the browser may end up talking to the wrong server).
    allow_reuse_address = False
    daemon_threads = True


class LocalServerV6(LocalServer):
    address_family = socket.AF_INET6


def main():
    handler = partial(Handler, directory=SITE_DIR)
    # "localhost" can mean 127.0.0.1 (IPv4) or ::1 (IPv6); browsers often try ::1 first.
    # So we listen on both. Both addresses only accept connections from this computer.
    servers = []
    for cls, host in ((LocalServer, HOST), (LocalServerV6, "::1")):
        try:
            servers.append(cls((host, PORT), handler))
        except OSError as e:
            if host == HOST or getattr(e, "winerror", None) == 10048 or e.errno in (48, 98):
                print(f"ERROR: port {PORT} is already in use by another program ({host}).")
                print("Close the other server (e.g. an old 'python -m http.server 8080' window) and try again,")
                print("or use another port:  set PORT=8081  (PowerShell: $env:PORT=8081)  then start this again.")
                sys.exit(1)
            # IPv6 not available on this computer: IPv4 alone is fine
    for s in servers[1:]:
        threading.Thread(target=s.serve_forever, daemon=True).start()

    print(f"NeverSick local demo:  http://localhost:{PORT}/demos.html#triage")
    print(f"Model: {MODEL} via {OLLAMA_URL}  (chat content is never logged)")
    print("Stop with Ctrl + C")
    try:
        servers[0].serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")


if __name__ == "__main__":
    main()
