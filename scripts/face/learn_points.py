"""MediaPipe 점이 GNM 얼굴의 어디인지, 얼굴형에 따라 어떻게 움직이는지 배웁니다. 순서는 points.mjs에 있습니다.

points.npz에 적는 것
  base  (478, 3)      기본 얼굴에서 점의 자리(m)
  move  (K+M, 478, 3) 얼굴형 값 K개마다 점이 움직이는 정도, 그리고 얼굴형과 상관없이 함께 흔들리는 모양 M개
  shake (478,)        남은 흔들림(mm)
"""
import json
import struct
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
MODES = 20  # 함께 흔들리는 모양의 수
RIDGE = 10  # 얼굴 300개로 배우느라 생기는 우연을 줄이는 값


def main():
    raw = json.loads((ROOT / ".harness/faces.json").read_text())
    file = (ROOT / "public/models/face-fit.bin").read_bytes()
    n = struct.unpack("<I", file[:4])[0]
    info = json.loads(file[4:4 + n])
    K, count = info["shapes"], info["count"]
    basis = np.frombuffer(file, "i1", K * count * 3, 4 + n).reshape(K, count, 3) * np.array(info["scale"])[:, None, None]
    skin = np.array(raw["base"]).reshape(-1, 3)
    faces = raw["faces"]

    hits = np.array([[h or [np.nan] * 3 for h in f["hits"]] for f in faces if f.get("hits")])
    base = np.nanmedian(hits, axis=0)
    near = np.array([np.linalg.norm(skin - b, axis=1).argmin() for b in base])
    move = basis[:, near]

    shape = np.array([f["shape"] for f in faces])
    miss = []
    for f in faces:
        c, s, cn, sn = np.cos(f["turn"]), np.sin(f["turn"]), np.cos(f["nod"]), np.sin(f["nod"])
        r = np.array([[1, 0, 0], [0, cn, -sn], [0, sn, cn]]) @ np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
        q = (base + np.einsum("k,kpc->pc", f["shape"], move)) @ r.T
        depth = f["far"] - q[:, 2]
        at = np.array(f["at"])
        # points.mjs의 카메라: 720x960, 거리 far에서 세로 38cm가 다 보임
        seen = np.stack([(at[:, 0] - 0.5) * 0.38 * 0.75, (0.5 - at[:, 1]) * 0.38], 1) * (depth / f["far"])[:, None]
        miss.append(np.c_[seen - q[:, :2], np.zeros(len(q))] @ r)
    miss = np.array(miss).reshape(len(faces), -1)
    x = np.c_[np.ones(len(faces)), shape]
    keep = np.diag([0.0] + [RIDGE] * K)
    learned = np.linalg.solve(x.T @ x + keep, x.T @ miss)
    rest = miss - x @ learned
    _, sv, vt = np.linalg.svd(rest, full_matrices=False)
    modes = vt[:MODES] * (sv[:MODES] / np.sqrt(len(faces)))[:, None]
    left = rest - rest @ vt[:MODES].T @ vt[:MODES]
    shake = 1000 * np.sqrt((left.reshape(len(faces), -1, 3) ** 2).sum(2).mean(0))
    np.savez_compressed(Path(__file__).with_name("points.npz"), base=(base + learned[0].reshape(-1, 3)).astype("f4"), move=np.concatenate([move + learned[1:].reshape(K, -1, 3), modes.reshape(MODES, -1, 3)]).astype("f2"), shake=shake.astype("f4"))
    print(f"점이 어긋난 정도 {1000 * np.sqrt((miss ** 2).mean() * 3):.2f}mm, 버릇을 빼면 {1000 * np.sqrt((rest ** 2).mean() * 3):.2f}mm, 함께 흔들리는 것까지 빼면 {np.sqrt((shake ** 2).mean()):.2f}mm")


main()
