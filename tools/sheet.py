import sys
from PIL import Image
out, cols, w, *names = sys.argv[1:]
cols, w = int(cols), int(w); ims = [Image.open(f'tests/shots/{n}').convert('RGB') for n in names]; h = max(round(i.height * w / i.width) for i in ims); rows = -(-len(ims) // cols)
S = Image.new('RGB', (cols * w, rows * h), (20, 20, 20))
for i, im in enumerate(ims): S.paste(im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), ((i % cols) * w, (i // cols) * h))
S.save(f'tests/shots/{out}', quality=88)
