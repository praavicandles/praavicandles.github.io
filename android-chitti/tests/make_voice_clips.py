# Makes real Telugu voice clips (Google voice) for the tests. Name = file, text = what is said.
import sys, subprocess, os
from gtts import gTTS
CLIPS = {
 "01-wake": "హాయ్ చిట్టి", "02-wake2": "చిట్టి", "03-howru": "ఎలా ఉన్నావ్", "04-time": "టైం ఎంత",
 "05-date": "ఈరోజు తేదీ ఎంత", "06-alarm": "ఉదయం ఆరు గంటలకు అలారం పెట్టు", "07-timer": "ఐదు నిమిషాలు టైమర్ పెట్టు",
 "08-story": "ఒక కథ చెప్పు", "09-weather": "ఈరోజు వాతావరణం ఎలా ఉంది", "10-battery": "బ్యాటరీ ఎంత ఉంది",
 "11-tithi": "ఈరోజు తిథి ఏమిటి", "12-news": "వార్తలు చెప్పు", "13-other": "నమస్కారం అందరికీ ఈరోజు పని ఉంది",
 "14-other2": "పాలు తీసుకురా",
}
d = sys.argv[1]; os.makedirs(d, exist_ok=True)
for k, t in CLIPS.items():
    mp3 = os.path.join(d, k + ".mp3"); gTTS(t, lang="te").save(mp3)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", mp3, "-af", "adelay=700|700,apad=pad_dur=1.5", "-ar", "16000", "-ac", "1", "-sample_fmt", "s16", os.path.join(d, k + ".wav")], check=True)
    os.remove(mp3)
print("clips:", len(CLIPS))
