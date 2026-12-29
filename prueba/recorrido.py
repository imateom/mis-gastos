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

def limites(a): return list(map(int, re.findall(r'\d+', a['bounds'])))
def exacto(t): return r'(^|\|)' + t + r'(\||$)'
def toca(rx, seg=15, baja=0, abajo=False, clase=None):
    f = time.time() + seg
    while time.time() < f:
        l = [a for a in nodos() if re.search(rx, a.get('text', '') + '|' + a.get('content-desc', ''), re.I) and (not clase or clase in a['class'])]
        l = [a for a in l if limites(a)[3] - limites(a)[1] > 30 and limites(a)[1] < 2330]
        if baja: l = [a for a in l if limites(a)[3] < 2130]
        if l:
            a = max(l, key=lambda a: limites(a)[1]) if abajo else l[0]
            x, y = centro(a); sh(f'input tap {x} {y}'); time.sleep(1.5); return True
        if baja: baja -= 1; desliza()
        time.sleep(0.6)
    di('NO ENCUENTRO', rx, [a['text'] or a['content-desc'] for a in nodos() if a['text'] or a['content-desc']][:40]); foto('falta'); return False
def desliza(d=900): sh(f'input swipe 540 {1000 + d // 2} 540 {1000 - d // 2} 700'); time.sleep(1.5)
def ve(rx, seg=25):
    f = time.time() + seg
    while time.time() < f:
        if busca(rx): return True
        time.sleep(0.7)
    di('NO VEO', rx); foto('no-veo'); return False
def escribe(i, t):
    e = [a for a in nodos() if 'EditText' in a['class']]
    if i >= len(e): di('sin campo', i); return
    x, y = centro(e[i]); sh(f'input tap {x} {y}'); time.sleep(2); sh('input text ' + t); time.sleep(1)
def cierra_teclado():
    if 'mInputShown=true' in sh('dumpsys input_method | grep mInputShown'): sh('input keyevent 4'); time.sleep(1)
APP = 'io.github.imateom.misgastos'
def abre(): sh(f'am start -n {APP}/.MainActivity')
def tab(x): return toca(exacto(x), abajo=True)
def paso(f):
    try: f()
    except Exception as e: di('ERROR', f.__name__, repr(e)); foto('error')

def instala(x):
    for k in range(12):
        r = subprocess.run(['adb', 'install', '-r', x], capture_output=True, text=True, timeout=120); di('instala', x, k, r.stdout.strip()[-200:], r.stderr.strip()[-300:])
        if 'Success' in r.stdout: return
        time.sleep(10)
def arriba(): return ' '.join(sh('dumpsys activity activities | grep -m1 -i resumed').split())[:120]
def real():
    instala('/tmp/real.apk'); abre(); di('abre:', ve('Empezar', 60)); foto('real-primera-vez')
    escribe(0, 'Ana%sPerez'); foto('real-teclado'); cierra_teclado(); escribe(1, 'secreta-larga'); cierra_teclado(); escribe(2, 'secreta-larga'); cierra_teclado()
    toca(exacto('Empezar')); di('crea cuenta:', ve('Anotar efectivo')); foto('real-inicio-vacio')
    toca('Anotar efectivo'); time.sleep(1); escribe(0, '1,50'); foto('real-anotar-teclado'); cierra_teclado(); escribe(1, 'pan'); cierra_teclado(); foto('real-anotar')
    toca(exacto('Guardar')); di('anota:', ve(r'1,50')); foto('real-anotado')
    tab('Reportes'); sh('input keyevent 4'); time.sleep(1.5); di('atras vuelve a Inicio:', ve('Anotar efectivo', 8))
    toca(exacto('Pan')); time.sleep(1); foto('real-detalle'); sh('input keyevent 4'); time.sleep(3); di('atras con detalle abierto en Inicio, queda:', arriba()); foto('real-atras-detalle-inicio')
    abre(); time.sleep(4); foto('real-vuelve-a-abrir')
    if busca('Cuenta como|Borrar este'): toca(exacto('Cerrar'), 5, abajo=False)
    tab('Movimientos'); toca(exacto('Pan')); time.sleep(1); sh('input keyevent 4'); time.sleep(3); di('atras con detalle abierto en Movimientos, queda:', arriba()); foto('real-atras-detalle-movimientos')
    abre(); time.sleep(3); tab('Mi cuenta'); foto('real-mi-cuenta'); toca('Conectar', 8); foto('real-conectar')
    sh(f'am force-stop {APP}'); abre(); di('pide contrasena:', ve('Olvid', 30)); foto('real-entrar'); escribe(0, 'secreta-larga'); cierra_teclado(); toca(exacto('Entrar')); di('datos siguen:', ve('1,50', 20))
    di(adb('uninstall', APP).strip())

def entra(): abre(); ve(exacto('Entrar'), 60); toca(exacto('Entrar')); di('demo dentro:', ve('Anotar efectivo'))
def demo():
    instala('/tmp/demo.apk'); entra(); time.sleep(1); foto('inicio')
    desliza(); foto('inicio-2'); desliza(); foto('inicio-3')
    tab('Movimientos'); foto('movimientos'); toca('SUPERMERCADO', baja=3); foto('detalle'); sh('input keyevent 4'); time.sleep(1); foto('detalle-tras-atras')
    if not busca('Anotar efectivo'): abre(); time.sleep(2); toca('Cerrar', 5)
    tab('Reportes'); foto('reportes'); desliza(); foto('reportes-calendario'); desliza(); foto('reportes-3')
    sh(f'am force-stop {APP}'); entra(); tab('Reportes'); toca(exacto('Trimestre')); desliza(); foto('reportes-trimestre')
    tab('Mi cuenta'); foto('mi-cuenta'); desliza(1100); foto('mi-cuenta-2')
def oscuro():
    sh('cmd uimode night yes'); sh(f'am force-stop {APP}'); entra(); time.sleep(1); foto('oscuro-inicio')
    tab('Movimientos'); foto('oscuro-movimientos'); tab('Reportes'); desliza(); foto('oscuro-reportes'); sh('cmd uimode night no')
def grande():
    sh('settings put system font_scale 1.3'); sh('wm density 480'); sh(f'am force-stop {APP}'); entra(); time.sleep(1); foto('letra-grande-inicio'); tab('Reportes'); foto('letra-grande-reportes')
    sh('settings put system font_scale 1.0'); sh('wm density reset')
def video():
    sh(f'am force-stop {APP}'); entra(); time.sleep(1)
    p = subprocess.Popen(['adb', 'shell', 'screenrecord --size 540x1200 --bit-rate 3000000 --time-limit 60 /sdcard/v.mp4'])
    time.sleep(2); desliza(700); desliza(700); tab('Movimientos'); desliza(700); tab('Reportes'); desliza(700); desliza(700); tab('Mi cuenta'); tab('Inicio'); time.sleep(1)
    sh('pkill -INT screenrecord'); p.wait(30); time.sleep(2); adb('pull', '/sdcard/v.mp4', R + '/recorrido.mp4')
sh('input keyevent 82'); sh('settings put secure show_ime_with_hard_keyboard 1'); di('android', sh('getprop ro.build.version.release').strip(), sh('getprop persist.sys.locale').strip(), sh('date').strip())
sh('settings put global sysui_demo_allowed 1'); sh('logcat -c')
for f in (real, demo, oscuro, grande, video): paso(f)
di('FIN'); log.write(sh('logcat -d | grep -E "AndroidRuntime|FATAL|Capacitor/Console|chromium" | tail -60'))
