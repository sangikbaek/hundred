#!/usr/bin/env python3
"""Bundle Brick Racer 3D into one offline HTML file.

All of src/*.js share one module scope (they are joined in ORDER), three.js 0.170 is bundled in,
and the two fonts are embedded as data URIs, so the page needs no network at all.

usage:  npm install            (once: three 0.170.0 + esbuild 0.24.0)
        python3 build.py [--dev] [--out FILE] [--artifact FILE]
  --dev       skip minifying (readable stack traces)
  --out       where to write the page (default: ../index.html)
  --artifact  also write the page without <html>/<head> wrappers (for hosts that add their own)
"""
import os, sys, subprocess, base64, re

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src')
ORDER = ['L00_core.js', 'L02_voxel.js', 'L03_models.js', 'L04_track.js', 'G10_world.js', 'L06_race.js', 'L08_audio.js',
         'G20_gfx.js', 'G21_tex.js', 'G22_brick.js', 'G23_world3d.js', 'G24_scenery.js', 'G26_fx.js', 'G27_cam.js',
         'G28_input.js', 'G29_hud.js', 'G30_main.js']

HEAD = """import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
"""

# Black Han Sans: a subset (the font has no reserved name); Russo One: the original file, unmodified
FONTS = (('Black Han Sans', 'bhs.woff2', 'font/woff2', 'woff2'), ('Russo One', 'russo.ttf', 'font/ttf', 'truetype'))


def arg(name, default=None):
    return sys.argv[sys.argv.index(name) + 1] if name in sys.argv else default


def bundle(dev):
    js = HEAD + "'use strict';\n"
    for f in ORDER:
        js += '\n// ---- ' + f + '\n' + open(os.path.join(SRC, f), encoding='utf-8').read().replace("'use strict';", '')
    entry, out = os.path.join(HERE, 'entry.js'), os.path.join(HERE, 'bundle.js')
    open(entry, 'w', encoding='utf-8').write(js)
    cmd = [os.path.join(HERE, 'node_modules/.bin/esbuild'), entry, '--bundle', '--format=iife', '--target=es2019',
           '--outfile=' + out, '--legal-comments=none', '--log-level=warning']
    if not dev:
        cmd.append('--minify')
    subprocess.run(cmd, check=True, cwd=HERE)
    return open(out, encoding='utf-8').read()


def main():
    js = bundle('--dev' in sys.argv)
    tpl = open(os.path.join(HERE, 'template.html'), encoding='utf-8').read()
    css = open(os.path.join(HERE, 'style.css'), encoding='utf-8').read()
    fonts = ''
    for fam, fn, mime, fmt in FONTS:
        b64 = base64.b64encode(open(os.path.join(HERE, 'fonts', fn), 'rb').read()).decode()
        fonts += "@font-face{font-family:'%s';src:url(data:%s;base64,%s) format('%s');font-display:block}\n" % (fam, mime, b64, fmt)
    body = tpl.replace('/*FONTS*/', fonts).replace('/*CSS*/', css)
    # the script goes last; '</script' must never appear inside it
    body = body.replace('//JS', js.replace('</script', '<\\/script'))
    out = os.path.abspath(arg('--out', os.path.join(HERE, '..', 'index.html')))
    open(out, 'w', encoding='utf-8').write(body)
    print('built', out, len(body) // 1024, 'KB')
    art = arg('--artifact')
    if art:
        m = re.search(r'<!-- artifact:start -->(.*)<!-- artifact:end -->', body, re.S)
        open(art, 'w', encoding='utf-8').write(m.group(1).strip() + '\n')
        print('built', os.path.abspath(art))


if __name__ == '__main__':
    main()
