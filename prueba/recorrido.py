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
def campo(i, t):
    for _ in range(20):
        if len([a for a in nodos() if 'EditText' in a['class']]) > i: break
        time.sleep(1)
    escribe(i, t)
def estado(x): di(x, '|', arriba(), '| pid', sh(f'pidof {APP}').strip(), '|', [a['text'] or a['content-desc'] for a in nodos() if a['text'] or a['content-desc']][:45])
def dentro(): return APP in arriba()
def reabre():
    abre(); ve('Olvid|Anotar efectivo|Cerrar', 30)
    if busca('Olvid'): campo(0, 'secreta-larga'); cierra_teclado(); toca(exacto('Entrar')); ve('Anotar efectivo')
def anota(monto, que, cerrar):
    di('--- anotar', monto, que, 'cerrando el teclado con Atras' if cerrar else 'sin cerrar el teclado')
    toca('Anotar efectivo'); time.sleep(1); campo(0, monto)
    if cerrar: cierra_teclado(); di('tras cerrar teclado 1, dentro:', dentro())
    campo(1, que)
    if cerrar: cierra_teclado(); time.sleep(3); di('tras cerrar teclado 2, dentro:', dentro())
    foto('anotar-' + que); toca(exacto('Guardar'))
    for k in range(4): time.sleep(1); di('  +', k, 'dentro:', dentro())
    estado('tras Guardar'); foto('anotado-' + que); di('anota', que, ':', dentro() and ve(monto, 10))
    if not dentro(): reabre(); di('al volver esta guardado:', ve(monto, 10)); foto('volver-' + que)
from PIL import Image
def barra(x):
    foto(x); im = Image.open(f'{R}/{n:02d}-{x}.png').convert('RGB'); w, h = im.size; f = [im.getpixel((c, 8)) for c in (w // 2, w // 3)]
    alto = [im.getpixel((c, y)) for c in range(30, 260) for y in range(35, 95)]; claros = sum(min(q) > 200 for q in alto); oscuros = sum(max(q) < 70 for q in alto)
    di('BARRA', x, 'fondo', f, 'pixeles claros/oscuros en la hora', claros, oscuros, 'abajo', im.getpixel((w // 4, h - 12)))
def hoja(): return bool(busca(exacto('Guardar')))
def atras_hoja(donde, que, abrir_):
    tab(donde); time.sleep(1); abrir_(); time.sleep(2); a = hoja(); cierra_teclado(); foto(f'{donde}-{que}-abierta'); sh('input keyevent 4'); time.sleep(3)
    di('ATRAS', donde, que, '| se abrio:', a, '| sigue en la app:', dentro(), '| hoja abierta:', hoja()); foto(f'{donde}-{que}-tras-atras')
    if not dentro(): reabre()
def real():
    instala('/tmp/real.apk'); abre(); di('abre:', ve('Empezar', 60)); barra('claro-crear')
    campo(0, 'Ana%sPerez'); barra('claro-teclado-crear'); cierra_teclado(); campo(1, 'secreta-larga'); cierra_teclado(); campo(2, 'secreta-larga'); cierra_teclado()
    toca(exacto('Empezar')); di('crea cuenta:', ve('Anotar efectivo')); pid = sh(f'pidof {APP}').strip()
    anota('2,75', 'jugo', False); anota('1,50', 'pan', True)
    for d in ('Inicio', 'Movimientos'):
        atras_hoja(d, 'detalle', lambda: toca('jugo')); atras_hoja(d, 'anotar', lambda: toca('Anotar efectivo'))
        estado('queda en ' + d)
    tab('Movimientos'); sh('input keyevent 4'); time.sleep(2); di('atras sin hoja en Movimientos: en Inicio', dentro() and ve('No cuenta como gasto', 5))
    di('mismo proceso, sin cierres:', pid == sh(f'pidof {APP}').strip(), pid)
    for modo in ('claro', 'oscuro'):
        sh('cmd uimode night ' + ('yes' if modo == 'oscuro' else 'no')); time.sleep(4); di(modo, 'dentro', dentro())
        if busca('Olvid') or not dentro(): barra(modo + '-entrar'); reabre()
        tab('Inicio'); time.sleep(1); barra(modo + '-inicio'); desliza(); barra(modo + '-inicio-desplazado')
        tab('Movimientos'); time.sleep(1); barra(modo + '-movimientos'); toca('jugo'); time.sleep(2); barra(modo + '-hoja'); campo(1, 's'); barra(modo + '-hoja-teclado'); cierra_teclado(); sh('input keyevent 4'); time.sleep(2)
        tab('Reportes'); time.sleep(1); barra(modo + '-reportes'); desliza(); barra(modo + '-reportes-desplazado'); tab('Mi cuenta'); time.sleep(1); barra(modo + '-cuenta')
    sh('cmd uimode night no'); time.sleep(2)
    for q, dens in (('letra-1.3', None), ('letra-1.3-pantalla-densa', '480')):
        sh('settings put system font_scale 1.3')
        if dens: sh('wm density ' + dens)
        sh(f'am force-stop {APP}'); reabre(); barra(q + '-inicio'); tab('Movimientos'); time.sleep(1); foto(q + '-movimientos')
    sh('settings put system font_scale 1.0'); sh('wm density reset'); sh(f'am force-stop {APP}'); reabre(); di('datos siguen:', ve('1,50', 5))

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
sh('logcat -G 16M')
# En el primer arranque Google Play se actualiza y Android cierra las apps que usan sus servicios: se apaga antes de probar.
for k in range(30):
    if 'disabled' in sh('pm disable-user --user 0 com.android.vending'): break
    time.sleep(3)
di('Play apagado', k); time.sleep(100)
paso(real)
di('FIN'); t = sh('logcat -d -v time')
open(R + '/logcat.txt', 'w').write('\n'.join(l for l in t.splitlines() if re.search(r'misgastos|FATAL|E/AndroidRuntime|Capacitor|WIN DEATH|lowmemory|am_crash|has died|F/DEBUG|F/libc|chromium', l))[-400000:])
