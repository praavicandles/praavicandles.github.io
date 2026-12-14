import json, sys, wave, os
from vosk import Model, KaldiRecognizer, SetLogLevel
SetLogLevel(-1)
m = Model(sys.argv[1]); d = sys.argv[2]
words = "హాయ్ చిట్టి చిట్టీ చిట్టీ చిట్టిని చిట్ట చిట్టా హై హలో హెలో టైం టైమ్ సమయం వార్తలు న్యూస్ కాల్ కథ పాట జోక్ అలారం టైమర్ పంచాంగం తిథి లిస్ట్ బ్యాటరీ వాతావరణం చెప్పండి చెప్పు".split()
SetLogLevel(0)
for w in words:
    print("WORD", w, flush=True); KaldiRecognizer(m, 16000, json.dumps([w, "[unk]"], ensure_ascii=False))
SetLogLevel(-1)
def run(f, grammar=None):
    wf = wave.open(f, "rb")
    r = KaldiRecognizer(m, wf.getframerate(), json.dumps(grammar, ensure_ascii=False)) if grammar else KaldiRecognizer(m, wf.getframerate())
    out = []
    while True:
        b = wf.readframes(4000)
        if not b: break
        if r.AcceptWaveform(b): out.append(json.loads(r.Result())["text"])
    out.append(json.loads(r.FinalResult())["text"])
    return " ".join(x for x in out if x)
for f in sorted(os.listdir(d)):
    if f.endswith(".wav"):
        p = os.path.join(d, f)
        print(f, "| free:", run(p), "| wake:", run(p, ["హాయ్ చిట్టి", "చిట్టి", "హాయ్", "హలో", "[unk]"]))
