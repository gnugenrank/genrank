"""얼굴에 쌓인 크림 그림(public/layers/face-1~6.webp)의 크림색을 흰색 하나로 맞춥니다.
3D 장면이 겹마다 흰색과 베이지를 번갈아 칠해, 쌓이는 동안 얼굴이 깜빡여 보였습니다. 두께, 가장자리, 명암은 그대로 둡니다.
  python scripts/photos/even_layers.py <원본이 있는 폴더>   (맞춘 그림을 다시 넣지 말고 3D에서 찍은 원본을 넣습니다)
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

OUT = Path(__file__).resolve().parents[2] / 'public/layers'
SRC = Path(sys.argv[1])
load = lambda i: np.asarray(Image.open(SRC / f'face-{i}.webp').convert('RGBA')).astype(float)
picture = lambda m: Image.fromarray((np.clip(m, 0, 1) * 255).astype('uint8'))
back = lambda im: np.asarray(im).astype(float) / 255
bare = load(0)
for i in range(1, 7):
    a = load(i)
    rgb = a[..., :3]
    # 맨 얼굴보다 밝아진 곳이 크림이 있는 자리입니다. 작은 구멍은 메우고 가장자리는 부드럽게 합니다
    cream = (rgb.mean(-1) - bare[..., :3].mean(-1) > 10) & (a[..., 3] > 128)
    area = back(picture(cream).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(0.8)))
    # 베이지일수록(파랑이 모자랄수록) 더 밝힙니다
    beige = np.clip((0.96 - rgb[..., 2] / np.maximum(rgb[..., 0], 1)) / 0.12, 0, 1)
    beige = back(picture(beige).filter(ImageFilter.GaussianBlur(1)))
    light = rgb.mean(-1) * (1 + 0.13 * beige)
    light = np.where(light > 225, 225 + 22 * np.tanh((light - 225) / 22), light)
    even = light[..., None] * np.array([1.006, 1.0, 0.988])
    a[..., :3] = np.clip(rgb * (1 - area[..., None]) + even * area[..., None], 0, 255)
    Image.fromarray(a.astype('uint8')).save(OUT / f'face-{i}.webp', quality=88, method=6)
