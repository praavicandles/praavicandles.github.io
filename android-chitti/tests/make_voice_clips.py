# Makes real Telugu voice clips (Google voice) for the tests. Name = file, text = what is said.
import sys, subprocess, os
from gtts import gTTS
CLIPS = {
 "01-wake": "హాయ్ చిట్టి", "02-wake2": "చిట్టి", "03-howru": "ఎలా ఉన్నావ్", "04-time": "టైం ఎంత",
 "05-date": "ఈరోజు తేదీ ఎంత", "06-alarm": "ఉదయం ఆరు గంటలకు అలారం పెట్టు", "07-timer": "ఐదు నిమిషాలు టైమర్ పెట్టు",
 "08-story": "ఒక కథ చెప్పు", "09-weather": "ఈరోజు వాతావరణం ఎలా ఉంది", "10-battery": "బ్యాటరీ ఎంత ఉంది",
 "11-tithi": "ఈరోజు తిథి ఏమిటి", "12-news": "వార్తలు చెప్పు", "13-other": "నమస్కారం అందరికీ ఈరోజు పని ఉంది",
 "14-other2": "పాలు తీసుకురా",
 "15-wake-slow": "హాయ్... చిట్టి", "16-wake-cmd": "హాయ్ చిట్టి టైం ఎంత", "17-chitti-cmd": "చిట్టి ఎలా ఉన్నావ్",
 "18-time2": "సమయం ఎంత అయింది", "19-time3": "ఇప్పుడు టైమ్ ఎంత", "20-news2": "ఈరోజు వార్తలు", "21-news3": "న్యూస్ చెప్పు",
 "22-call": "అమ్మకి కాల్ చెయ్యి", "23-reminder": "రాత్రి తొమ్మిది గంటలకు మందులు గుర్తు చెయ్యి", "24-hello": "హలో చిట్టి",
 "25-panchang": "పంచాంగం చెప్పు", "26-list": "లిస్ట్ లో పాలు రాయి", "27-song": "ఒక పాట పెట్టు", "28-joke": "ఒక జోక్ చెప్పు",
 "35-where": "హాయ్ చిట్టి మనం ఎక్కడ ఉన్నాం", "36-quiz": "హాయ్ చిట్టి లెక్కల క్విజ్", "37-tv": "హాయ్ చిట్టి టీవీ సౌండ్ పెంచు",
 "38-ac": "హాయ్ చిట్టి ఏసీ ఇరవై నాలుగు పెట్టు", "39-homework": "హాయ్ చిట్టి నా హోంవర్క్ చూడు", "40-dock": "హాయ్ చిట్టి ఛార్జింగ్ కి వెళ్ళు",
}
d = sys.argv[1]; os.makedirs(d, exist_ok=True)
for k, t in CLIPS.items():
    mp3 = os.path.join(d, k + ".mp3"); gTTS(t, lang="te", slow=k.endswith("slow")).save(mp3)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", mp3, "-af", "adelay=700|700,apad=pad_dur=1.5", "-ar", "16000", "-ac", "1", "-sample_fmt", "s16", os.path.join(d, k + ".wav")], check=True)
    os.remove(mp3)
# Other voices: a child's high voice (his small daughter) and a deep voice, made by shifting the pitch of the same clips.
# The Google voice is a woman's, so a child's voice is about 10-20% higher; 1.3 is a very high voice (checked, reported only).
VAR = {"29-kid-wake": ("01-wake", 1.15), "30-kid-wakecmd": ("16-wake-cmd", 1.1), "31-kid-howru": ("03-howru", 1.15),
       "33-kid-chitti": ("02-wake2", 1.1), "34-kid-hello": ("24-hello", 1.15), "32-deep-wake": ("01-wake", 0.78),
       "41-kid-high": ("01-wake", 1.3)}
for k, (src, f) in VAR.items():
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", os.path.join(d, src + ".wav"), "-af",
                    f"asetrate={int(16000*f)},aresample=16000,atempo={1/f:.4f}", "-ar", "16000", "-ac", "1", "-sample_fmt", "s16",
                    os.path.join(d, k + ".wav")], check=True)
print("clips:", len(CLIPS) + len(VAR))
