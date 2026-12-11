"""원본 HTML/CSS/JS에서 파일을 직접 열 수 있는 체험 HTML을 다시 만듭니다. 배포 빌드는 필요 없습니다."""
from pathlib import Path
import re
import base64
import mimetypes
root=next(p for p in (Path(__file__).resolve().parent,Path(__file__).resolve().parents[1]) if (p/'index.html').exists())
import subprocess
js=subprocess.check_output(['node','scripts/bundle-demo.mjs'],cwd=root,text=True)
# Include the default student character in the standalone file as well.
character='data:image/webp;base64,'+base64.b64encode((root/'assets/character-default.webp').read_bytes()).decode()
js=js.replace("assets/character-default.webp",character)
logo = 'data:image/webp;base64,' + base64.b64encode((root/'assets/logo-icon.webp').read_bytes()).decode()
js=js.replace('assets/logo-icon.webp', logo)
for avatar_file in (root/'assets/avatar').glob('*'):
    if avatar_file.suffix not in ('.png','.svg','.webp'): continue
    js=js.replace('assets/avatar/'+avatar_file.name, 'data:'+(mimetypes.guess_type(avatar_file.name)[0] or 'image/png')+';base64,'+base64.b64encode(avatar_file.read_bytes()).decode())
html=(root/'index.html').read_text()
html=re.sub(r'<script[^>]*data-runtime-sdk[^>]*></script>','',html)
# Embed the shop decorations and page backdrop in the file-open demo.
def inline_style(match):
    css=(root/match.group(1)).read_text()
    css=re.sub(r'url\(fonts/([^\)]+\.woff2)\)',lambda font:'url("data:font/woff2;base64,'+base64.b64encode((root/'vendor/fonts'/font.group(1)).read_bytes()).decode()+'")',css)
    css=re.sub(r"url\(['\"]?\.\./assets/shop/([^'\")]+)['\"]?\)",lambda asset:'url("data:'+(mimetypes.guess_type(asset.group(1))[0] or 'application/octet-stream')+';base64,'+base64.b64encode((root/'assets/shop'/asset.group(1)).read_bytes()).decode()+'")',css)
    backdrop='../assets/bg-pastel-nebula.webp'
    if backdrop in css:
        image=base64.b64encode((root/'assets/bg-pastel-nebula.webp').read_bytes()).decode()
        css=css.replace(backdrop,'data:image/webp;base64,'+image)
    return '<style>'+css+'</style>'
html=re.sub(r'<link rel="stylesheet" href="([^"]+)">',inline_style,html)
html=html.replace('<script src="config.js"></script>','<script>window.STARTODAY_CONFIG={supabaseUrl:"",supabaseKey:""};</script>')
# 파일을 직접 열어 보는 체험본은 인라인 스크립트·스타일을 쓰므로 자기 자신만 허용한다.
html=html.replace("script-src 'self'","script-src 'self' 'unsafe-inline'")
html=html.replace('<script type="module" src="js/app.js"></script>','<script>'+js.replace('</script','<\\/script')+'</script>')
(root/'startoday-demo.html').write_text(html)
print('startoday-demo.html generated')

