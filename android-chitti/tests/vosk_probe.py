import json, sys, wave, os
from vosk import Model, KaldiRecognizer, SetLogLevel
SetLogLevel(-1)
m = Model(sys.argv[1]); d = sys.argv[2]
words = ["హాయ్", "చిట్టి", "చిట్టీ", "హాయ్ చిట్టి", "హై", "హలో"]
print("VOCAB check (grammar keeps only known words):")
for w in words:
    r = KaldiRecognizer(m, 16000, json.dumps([w, "[unk]"]))
    print("  ", w)
def run(f, grammar=None):
    wf = wave.open(f, "rb")
    r = KaldiRecognizer(m, wf.getframerate(), json.dumps(grammar)) if grammar else KaldiRecognizer(m, wf.getframerate())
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
        print(f, "| free:", run(p), "| wake:", run(p, ["హాయ్ చిట్టి", "చిట్టి", "హాయ్", "[unk]"]))
