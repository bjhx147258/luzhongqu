from pathlib import Path
import json
root=Path(__file__).resolve().parent
src=root/'src'
read=lambda name:(src/name).read_text(encoding='utf-8')
editor=read('textfall.html')
art=editor[editor.index('function art('):editor.index('let hostBackground')].replace('function art(','function textfallArt(',1)
bundle='const textfallSource = '+json.dumps(editor,ensure_ascii=False).replace('</','<\\/')+';\n'+art
app=read('app.js').replace('/* BUILD:TEXTFALL */',bundle)
html=read('page.html').replace('<!-- BUILD:STYLE -->','<style>'+read('style.css')+'</style>').replace('<!-- BUILD:APP -->','<script>'+app+'</script>')
(root/'index.html').write_text(html,encoding='utf-8')
print('Built index.html')
