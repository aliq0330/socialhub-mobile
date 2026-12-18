"""NIGHTFALL sounds: cut, level and encode the CC0 Freesound clips listed in assets/nightfall/THIRD_PARTY.md.

Usage: python3 tools/nightfall/build_audio.py <folder with the downloaded clips (<name>.mp3)> assets/nightfall/audio

Every clip is trimmed (start/length in seconds), faded out, peak-normalised and encoded as AAC (.m4a, plays on iOS, Android and web).
Sounds heard from other players get three stereo files (<name>_l, <name>_c, <name>_r): expo-audio has no pan control on native,
so the game picks the file by the sound's direction and sets the volume by distance (audio/spatial.ts). The web build pans with
Web Audio instead and uses the centre file. The source clips are not committed (RULES.md M.3 spirit: only built output).
"""
import os, subprocess, sys

# name: (source, start, length, peak dB, spatial, fade-out s)
CLIPS = {
    'fire_ak': ('fire_ak', 0.0, 1.2, -1, True, 0.5),
    'fire_m4': ('fire_m4', 0.0, 1.2, -1, True, 0.5),
    'fire_smg': ('fire_smg', 0.0, 0.9, -2, True, 0.4),
    'fire_sniper': ('fire_sniper', 0.0, 1.5, -0.5, True, 0.6),
    'fire_shotgun': ('fire_shotgun', 0.04, 1.6, -0.5, True, 0.6),
    'fire_glock': ('fire_glock', 0.10, 0.9, -2, True, 0.4),
    'fire_deagle': ('fire_deagle', 0.0, 1.3, -0.5, True, 0.5),
    'reload_rifle': ('reload_rifle', 0.45, 2.6, -4, False, 0.2),
    'reload_pistol': ('reload_pistol', 0.10, 1.9, -4, False, 0.2),
    'reload_smg': ('reload_smg', 0.05, 3.7, -4, False, 0.2),
    'shotgun_pump': ('shotgun_pump', 0.80, 0.8, -4, False, 0.1),
    'bolt': ('bolt', 1.10, 1.5, -4, False, 0.2),
    'switch': ('switch', 0.36, 0.45, -6, False, 0.1),
    'knife_draw': ('knife_draw', 0.50, 0.8, -6, False, 0.2),
    'knife_swing': ('knife_swing', 0.45, 0.6, -6, True, 0.2),
    'knife_hit': ('knife_hit', 0.33, 0.6, -4, False, 0.2),
    'step_1': ('step_concrete', 0.00, 0.35, -8, True, 0.12),
    'step_2': ('step_concrete', 1.03, 0.35, -8, True, 0.12),
    'step_3': ('step_concrete', 2.19, 0.35, -8, True, 0.12),
    'step_4': ('step_single', 0.0, 0.35, -8, True, 0.12),
    'step_wet_1': ('step_wet', 0.02, 0.38, -8, True, 0.12),
    'step_wet_2': ('step_wet', 0.83, 0.36, -8, True, 0.12),
    'splash': ('splash', 0.0, 0.4, -8, True, 0.12),
    'rain': ('rain', 0.0, 15.4, -10, False, 0.0),
    'thunder_1': ('thunder_1', 6.10, 2.7, -3, False, 1.2),
    'thunder_2': ('thunder_2', 0.25, 4.0, -3, False, 1.5),
    'wind': ('wind', 0.0, 6.2, -14, False, 0.0),
    'explosion': ('explosion', 0.60, 5.0, -0.3, True, 2.0),
    'bomb_armed': ('bomb_armed', 0.10, 1.1, -4, False, 0.2),
    'beep': ('beep', 0.03, 0.12, -6, True, 0.02),
    'keypad': ('keypad', 0.25, 2.0, -4, False, 0.1),
    'ricochet': ('ricochet', 0.0, 0.7, -8, True, 0.2),
    'impact': ('impact_soft', 0.0, 0.3, -6, True, 0.1),
    'hit_flesh': ('hit_flesh', 0.05, 0.5, -4, False, 0.2),
    'glass': ('glass', 0.12, 0.85, -6, True, 0.3),
    'jump': ('jump', 0.02, 0.33, -10, False, 0.08),
    'land': ('land', 0.48, 0.5, -10, True, 0.2),
    'ui_click': ('ui_click2', 0.0, 0.14, -10, False, 0.03),
    'metal_hit': ('metal_hit', 0.0, 0.6, -8, True, 0.2),
    'body_fall': ('body_fall', 0.25, 1.2, -6, True, 0.4),
    'electric_hum': ('electric_hum', 0.1, 7.5, -20, False, 0.0),
    'radio': ('radio', 0.0, 1.2, -8, False, 0.2),
    'round_win': ('round_win', 0.0, 4.3, -3, False, 1.0),
    'round_lose': ('round_lose', 0.0, 4.5, -3, False, 1.5),
    'defuse_cut': ('wirecut', 1.35, 1.2, -6, False, 0.2),
    'city': ('city', 0.0, 27.0, -18, False, 0.0),
    'shell': ('shell', 0.65, 0.45, -14, False, 0.15),
}
LOOPS = {'rain', 'wind', 'electric_hum', 'city'}
# Constant-power pan for the left/right files: about 50 degrees off centre.
PAN = {'l': (0.95, 0.31), 'c': (0.707, 0.707), 'r': (0.31, 0.95)}


def run(cmd):
    subprocess.run(cmd, check=True, capture_output=True)


def peak_db(path):
    out = subprocess.run(['ffmpeg', '-i', path, '-af', 'volumedetect', '-f', 'null', '-'], capture_output=True, text=True).stderr
    for line in out.splitlines():
        if 'max_volume' in line:
            return float(line.split(':')[1].split()[0])
    return 0.0


def main(src, dst):
    os.makedirs(dst, exist_ok=True)
    tmp = os.path.join(dst, '_tmp.wav')
    for name, (source, start, length, target, spatial, fade) in CLIPS.items():
        inp = os.path.join(src, source + '.mp3')
        filt = f'atrim=start={start}:duration={length},asetpts=PTS-STARTPTS'
        if fade > 0:
            filt += f',afade=t=out:st={max(0.0, length - fade)}:d={fade}'
        if name in LOOPS:
            filt += ',afade=t=in:d=0.25'
        run(['ffmpeg', '-y', '-i', inp, '-ac', '1', '-ar', '44100', '-af', filt, tmp])
        gain = target - peak_db(tmp)
        variants = ['l', 'c', 'r'] if spatial else ['c']
        for v in variants:
            left, right = PAN[v]
            out = os.path.join(dst, f'{name}_{v}.m4a' if spatial else f'{name}.m4a')
            if spatial:
                af = f'volume={gain}dB,pan=stereo|c0={left}*c0|c1={right}*c0'
                run(['ffmpeg', '-y', '-i', tmp, '-af', af, '-c:a', 'aac', '-b:a', '80k', out])
            else:
                run(['ffmpeg', '-y', '-i', tmp, '-af', f'volume={gain}dB', '-ac', '1', '-c:a', 'aac', '-b:a', '64k', out])
    os.remove(tmp)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
