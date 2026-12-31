from pathlib import Path
import json
root=Path(__file__).resolve().parent
src=root/'src'
read=lambda name:(src/name).read_text(encoding='utf-8')
editor=read('textfall.html')
accent_start=editor.index('function accentPositions(')
accent_end=editor.index("\n$('autoPick')",accent_start)
art=editor[editor.index('function art('):editor.index('let hostBackground')].replace('function art(','function textfallArt(',1)
bundle='const textfallSource = '+json.dumps(editor,ensure_ascii=False).replace('</','<\\/')+';\n'+editor[accent_start:accent_end]+'\n'+art
app=read('app.js').replace('/* BUILD:TEXTFALL */',bundle).replace('/* BUILD:PUBLICATION */',read('publish.js'))
html=read('page.html').replace('<!-- BUILD:STYLE -->','<style>\n'+read('style.css')+'\n</style>').replace('<!-- BUILD:APP -->','<script>\n'+app+'\n</script>')
(root/'index.html').write_text(html,encoding='utf-8')
print('Built index.html')
