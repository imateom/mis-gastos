import os, re, subprocess, time, xml.etree.ElementTree as ET
R = '/tmp/r'; os.makedirs(R, exist_ok=True); log = open(R + '/log.txt', 'w', buffering=1); n = 0
def di(*a): print(*a, flush=True); print(*a, file=log)
def adb(*a, **k): return subprocess.run(['adb', *a], capture_output=True, text=True, timeout=60, **k).stdout
def sh(c): return adb('shell', c)
def foto(x):
    global n; n += 1
    open(f'{R}/{n:02d}-{x}.png', 'wb').write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
def nodos():
    for _ in range(4):
        sh('uiautomator dump /sdcard/u.xml'); t = sh('cat /sdcard/u.xml')
        try: return [x.attrib for x in ET.fromstring(t[t.index('<?xml'):]).iter('node')]
        except Exception: time.sleep(1)
    return []
def busca(rx, clase=None):
    for a in nodos():
        if re.search(rx, a.get('text', '') + '|' + a.get('content-desc', ''), re.I) and (not clase or clase in a['class']): return a
def centro(a): x = list(map(int, re.findall(r'\d+', a['bounds']))); return (x[0] + x[2]) // 2, (x[1] + x[3]) // 2
def toca(rx, seg=25, baja=False, clase=None):
    f = time.time() + seg
    while time.time() < f:
        a = busca(rx, clase)
        if a and baja:
            y1, y2 = [int(v) for v in re.findall(r'\d+', a['bounds'])[1::2]]
            if y2 - y1 < 90 or y2 > 2150: a = None
        if a:
            x, y = centro(a); sh(f'input tap {x} {y}'); time.sleep(1.2); return True
        if baja: sh('input swipe 540 1700 540 900 300')
        time.sleep(0.7)
    foto('falta'); di('NO ENCUENTRO', rx, [a['text'] or a['content-desc'] for a in nodos() if a['text'] or a['content-desc']][:40]); raise SystemExit(1)
def ve(rx, seg=25):
    f = time.time() + seg
    while time.time() < f:
        if busca(rx): return True
        time.sleep(0.7)
    foto('no-veo'); di('NO VEO', rx, [a['text'] or a['content-desc'] for a in nodos() if a['text'] or a['content-desc']][:40]); return False
def escribe(i, t):
    for k in range(3):
        e = [a for a in nodos() if 'EditText' in a['class']][i]; x, y = centro(e); sh(f'input tap {x} {y}'); time.sleep(2.5); sh('input text ' + t); time.sleep(1)
        v = [a for a in nodos() if 'EditText' in a['class']]; di('campo', i, 'intento', k, [(a['text'], a['focused'], a['bounds']) for a in v])
        if k or i == 0: foto(f'campo{i}')
        if 'mInputShown=true' in sh('dumpsys input_method | grep mInputShown'): sh('input keyevent 4'); time.sleep(1)
        if i < len(v) and v[i]['text'] and v[i]['text'] not in ('1,50', 'Pan') or t in ('1,50', 'pan'): return
def dedo(k=1): adb('emu', 'finger', 'touch', str(k)); time.sleep(0.6); adb('emu', 'finger', 'remove'); time.sleep(1)
try:
    for s in ('window_animation_scale', 'transition_animation_scale', 'animator_duration_scale'): sh(f'settings put global {s} 0')
    sh('locksettings set-pin 1111'); sh('am start -a android.settings.FINGERPRINT_ENROLL'); time.sleep(4); foto('registro')
    for k in range(45):
        v = nodos(); t = ' '.join(a['text'] for a in v)
        if k % 6 == 0: di('registro', k, t[:160])
        e = [a for a in v if 'EditText' in a['class']]
        if re.search('PIN', t) and e: sh('input text 1111'); sh('input keyevent 66'); time.sleep(2); continue
        b = next((a for a in v if re.fullmatch(r'(I agree|More|Next|Agree|Done|Start|OK|Continue)', a['text'], re.I)), None)
        if re.search('Fingerprint added', t): foto('registrada'); break
        if b: x, y = centro(b); sh(f'input tap {x} {y}'); time.sleep(1); continue
        dedo()
    sh('input keyevent 3')
    di('huellas:', re.sub(r'\s+', ' ', sh('dumpsys fingerprint | grep -i -m3 -E "count|prints"')))
    di(adb('install', '-r', 'app-gastos/android/app/build/outputs/apk/release/app-release.apk').strip())
    sh('logcat -c'); sh('am start -n io.github.imateom.misgastos/.MainActivity')
    di('abre:', ve('Empezar', 60)); foto('abre')
    escribe(0, 'Ana%sPerez'); escribe(1, 'secreta-larga'); escribe(2, 'secreta-larga'); toca('^Empezar'); di('crea cuenta:', ve('Anotar gasto')); foto('inicio')
    toca('Anotar gasto'); ve('Cu.nto'); escribe(0, '1,50'); escribe(1, 'pan'); foto('anotar'); toca('^Guardar'); di('anota:', ve(r'1,50'))
    foto('anotado'); toca('Reportes'); time.sleep(1); sh('input keyevent 4'); di('atras vuelve a Inicio:', ve('Anotar gasto', 8)); foto('atras')
    if busca('Google Lens'): sh('am start -n io.github.imateom.misgastos/.MainActivity'); time.sleep(3)
    toca('Mi cuenta'); toca('^Entrar con huella', 40, baja=True); time.sleep(2); foto('pide-huella'); dedo(); di('activa huella:', ve('Dejar de usar', 15) or ve('Listo', 5)); foto('activada')
    sh('am force-stop io.github.imateom.misgastos'); sh('am start -n io.github.imateom.misgastos/.MainActivity'); di('ofrece huella:', ve('^Entrar con huella', 40)); foto('entrar')
    toca('^Entrar con huella'); time.sleep(2); dedo(9); time.sleep(1); di('dedo ajeno no entra:', not busca('Anotar gasto')); dedo(1); di('entra con huella:', ve('Anotar gasto', 20)); foto('dentro')
    di('datos siguen:', ve('1,50', 5))
    toca('Mi cuenta'); toca('Guardar una copia', 40, baja=True); time.sleep(5); foto('compartir-copia'); di('compartir copia:', 'ChooserActivity' in sh('dumpsys activity activities | grep -i -m3 resumed') or bool(busca('Share|Sharing|Quick')))
    sh('input keyevent 4'); time.sleep(2); toca('Reportes'); toca('Pasar este reporte', 40, baja=True); time.sleep(2); foto('vista-previa'); toca('Compartir Excel'); time.sleep(5); foto('compartir-excel')
    di('compartir excel:', sh('dumpsys activity activities | grep -i -m3 resumed').strip()[:200], [a['text'] for a in nodos() if a['text']][:12])
    di('FIN')
except SystemExit: pass
except Exception as e: di('ERROR', repr(e)); foto('error')
log.write(sh('logcat -d -t 400 | grep -E "AndroidRuntime|FATAL|Capacitor|chromium|Biometric" | tail -40'))
