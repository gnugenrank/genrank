"""GNM Head(구글, Apache 2.0)에서 얼굴 모양과 크림을 바를 곳의 넓이를 뽑습니다.

    python scripts/face/build_face.py <gnm_head.npz> <gnm_body.npz>

원본은 https://huggingface.co/google/gnm-v4 의 v4_0 폴더에서 받습니다. 커서(54MB, 79MB) 저장소에 넣지 않습니다. numpy만 있으면 됩니다.

만드는 것
  public/models/face.glb  얼굴(skin, eyes)과 크림을 바를 곳(cream). 단위는 m
  public/models/face-fit.bin  사진에 맞춰 얼굴형을 바꾸는 값(lib/face-fit.ts). 사진의 점이 얼굴 어디인지는 points.npz에서 읽습니다
  data/face.json          넓이(cm2). 화면의 두께와 기간은 이 값으로 계산합니다(lib/layers.ts)

cream의 _GROW는 크림이 두꺼워지는 방향입니다. 길이는 안쪽에서 1, 가장자리에서 0입니다.
"""
import hashlib
import heapq
import json
import struct
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SHA = {
    "head": "89bfb586614cf9baf7afbbe552877d6e96ea9d1877117fb8d01ebca0b0a2fc44",
    "body": "262c7a3ff1a3b28926b3b251324a58c465eace7a8d1950c9da28f41db3556353",
}
SMOOTH = 20  # 방향을 고르게 펴는 횟수. 펴지 않으면 콧방울처럼 오목한 곳의 면이 뒤집힙니다
SHAPES = 40  # 얼굴형을 바꾸는 값의 수. GNM의 253개 중 앞의 것일수록 크게 바꿉니다
EDGE = 0.007  # 가장자리에서 이만큼(m) 들어오면 제 두께가 됩니다


def load(path, kind):
    got = hashlib.sha256(Path(path).read_bytes()).hexdigest()
    if got != SHA[kind]:
        sys.exit(f"{path}: GNM v4.0 {kind} 파일이 아닙니다 ({got[:12]}…)")
    d = np.load(path, allow_pickle=False)
    names = [str(n) for n in d["vertex_group_names"]]
    group = lambda n: d["vertex_groups"][names.index(n)]
    return d["template_vertex_positions"].astype(float), d["triangles"], names, group


def cross(v, t):
    return np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])


def area(v, t, weight):
    """꼭짓점마다 0~1로 적힌 부위의 넓이(cm2)"""
    return float((np.linalg.norm(cross(v, t), axis=1) / 2 * weight[t].mean(1)).sum() * 1e4)


def unit(a):
    return a / (np.linalg.norm(a, axis=1)[:, None] + 1e-12)


def normals(v, t):
    n, f = np.zeros_like(v), cross(v, t)
    for k in range(3):
        np.add.at(n, t[:, k], f)
    return unit(n)


def pairs(t):
    return np.unique(np.sort(np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), axis=1), axis=0, return_counts=True)


def rim_distance(v, t):
    """가장자리에서 면을 따라 잰 거리(m)"""
    e, count = pairs(t)
    near = {}
    for a, b in e:
        d = float(np.linalg.norm(v[a] - v[b]))
        near.setdefault(int(a), []).append((int(b), d))
        near.setdefault(int(b), []).append((int(a), d))
    dist = np.full(len(v), np.inf)
    heap = [(0.0, int(i)) for i in np.unique(e[count == 1])]
    for _, i in heap:
        dist[i] = 0
    while heap:
        d, i = heapq.heappop(heap)
        if d > dist[i]:
            continue
        for j, w in near[i]:
            if d + w < dist[j]:
                dist[j] = d + w
                heapq.heappush(heap, (d + w, j))
    return dist


def write_glb(path, meshes):
    """meshes: 이름 → ({속성: 배열}, 삼각형). 위치와 법선은 정수로 줄여 담습니다(KHR_mesh_quantization)."""
    blob, views, access, nodes, out = b"", [], [], [], []

    def add(raw, target, stride=None, **info):
        nonlocal blob
        blob += b"\0" * (-len(blob) % 4)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(raw), "target": target, **({"byteStride": stride} if stride else {})})
        blob += raw
        access.append({"bufferView": len(views) - 1, **info})
        return len(access) - 1

    for name, (attrs, tris) in meshes.items():
        prim, node = {}, {"name": name, "mesh": len(out)}
        for key, a in attrs.items():
            if key == "_GROW":
                prim[key] = add(a.astype("<f4").tobytes(), 34962, componentType=5126, count=len(a), type="VEC3")
            elif key == "NORMAL":
                q = np.zeros((len(a), 4), "i1")
                q[:, :3] = np.round(a * 127)
                prim[key] = add(q.tobytes(), 34962, 4, componentType=5120, normalized=True, count=len(a), type="VEC3")
            else:
                scale = float(np.abs(a).max())
                q = np.zeros((len(a), 4), "<i2")
                q[:, :3] = np.round(a / scale * 32767)
                lo, hi = q[:, :3].min(0).tolist(), q[:, :3].max(0).tolist()
                prim[key] = add(q.tobytes(), 34962, 8, componentType=5122, normalized=True, count=len(a), type="VEC3", min=lo, max=hi)
                node["scale"] = [scale] * 3
        index = add(tris.astype("<u2").tobytes(), 34963, componentType=5123, count=tris.size, type="SCALAR")
        out.append({"name": name, "primitives": [{"attributes": prim, "indices": index}]})
        nodes.append(node)
    blob += b"\0" * (-len(blob) % 4)
    doc = {
        "asset": {"version": "2.0", "generator": "build_face.py", "copyright": "GNM Head v4.0, Google LLC, Apache-2.0. 얼굴 부분만 뽑아 줄였습니다"},
        "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"nodes": list(range(len(nodes)))}], "nodes": nodes, "meshes": out,
        "buffers": [{"byteLength": len(blob)}], "bufferViews": views, "accessors": access,
    }
    text = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    path.write_bytes(struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(blob)) + struct.pack("<II", len(text), 0x4E4F534A) + text + struct.pack("<II", len(blob), 0x004E4942) + blob)


def write_fit(path, basis, cream):
    """머리말(JSON) 뒤에 얼굴형 값(int8, 값마다 배율 하나), 크림 꼭짓점이 피부의 몇 번째인지(uint16), 사진의 점이 움직이는 정도(int8)를 담습니다."""
    points = Path(__file__).with_name("points.npz")
    learned = np.load(points, allow_pickle=False) if points.exists() else None
    info, blob = {"shapes": len(basis), "count": basis.shape[1], "cream": len(cream)}, b""

    def pack(a):
        nonlocal blob
        scale = np.abs(a).max((1, 2)) / 127
        blob += np.round(a / scale[:, None, None]).astype("i1").tobytes()
        blob += b"\0" * (-len(blob) % 4)
        return [float(f"{x:.6g}") for x in scale]

    info["scale"] = pack(basis)
    blob += cream.astype("<u2").tobytes()
    blob += b"\0" * (-len(blob) % 4)
    if learned is not None:
        info["points"] = np.c_[learned["base"].round(6), learned["shake"].round(2)].astype(float).round(6).tolist()
        info["pointScale"] = pack(learned["move"].astype(float))
    text = json.dumps(info, separators=(",", ":")).encode()
    text += b" " * (-(len(text) + 4) % 4)
    path.write_bytes(struct.pack("<I", len(text)) + text + blob)


def write_paint(path, p, group, eye_from):
    """점을 찾을 때(points.mjs) 사람 얼굴처럼 보이게 칠할 꼭짓점 번호. 웹에는 쓰지 않습니다."""
    lip = np.flatnonzero(np.maximum(group("upper_lip"), group("lower_lip")) > 0.5)
    brow, iris, pupil = [], [], []
    for side in ("left", "right"):
        g = np.flatnonzero(group(f"{side}_brow_region") > 0.5)
        line = np.polyfit(p[g, 0], p[g, 1], 2)
        brow += g[np.abs(p[g, 1] - np.polyval(line, p[g, 0])) < 0.004].tolist()
        e = eye_from + np.flatnonzero((p[eye_from:, 0] > 0) == (p[g, 0].mean() > 0))
        far = np.linalg.norm(p[e, :2] - p[e[p[e, 2].argmax()], :2], axis=1)
        iris += e[far < 0.006].tolist()
        pupil += e[far < 0.0025].tolist()
    path.write_text(json.dumps({"lip": lip.tolist(), "brow": brow, "iris": iris, "pupil": pupil}, separators=(",", ":")) + "\n")


def main(head, body):
    v, t, names, group = load(head, "head")
    sum_of = lambda ns: np.clip(sum(group(n) for n in ns), 0, 1)
    face = sum_of([n for n in names if n.endswith("_region")]) * group("skin_exterior")
    bare = np.maximum(sum_of(["upper_lip", "lower_lip"]), sum_of(["left_orbital_region", "right_orbital_region"]))
    where = face * (1 - bare)

    center = v[np.unique(t[(where[t] > 0.5).all(1)])].mean(0)
    v = v - center

    def pick(mask):
        ids = np.unique(t[mask])
        return ids, np.searchsorted(ids, t[mask])

    n = normals(v, t)
    meshes, used = {}, []
    for name, g in (("skin", "skin_exterior"), ("eyes", "eye_exteriors")):
        ids, tris = pick((group(g)[t] > 0.5).all(1))
        used.append(ids)
        meshes[name] = ({"POSITION": v[ids], "NORMAL": n[ids]}, tris)

    ids, tris = pick((where[t] > 0.5).all(1))
    p, grow = v[ids], n[ids]
    e, _ = pairs(tris)
    for _ in range(SMOOTH):
        s = grow.copy()
        np.add.at(s, e[:, 0], grow[e[:, 1]])
        np.add.at(s, e[:, 1], grow[e[:, 0]])
        grow = unit(s)
    k = np.clip(rim_distance(p, tris) / EDGE, 0, 1)
    k = k * k * (3 - 2 * k)
    meshes["cream"] = ({"POSITION": p, "_GROW": grow * k[:, None]}, tris)
    flipped = ((cross(p + grow * k[:, None] * 0.0072, tris) * cross(p, tris)).sum(1) < 0).sum()

    out = ROOT / "public/models/face.glb"
    write_glb(out, meshes)
    kept = np.concatenate(used)
    basis = np.load(head, allow_pickle=False)["vertex_identity_basis"][:SHAPES][:, kept]
    write_paint(Path(__file__).with_name("paint.json"), v[kept], lambda n: group(n)[kept], len(used[0]))
    write_fit(out.with_name("face-fit.bin"), basis, np.searchsorted(used[0], ids))
    bv, bt, _, bgroup = load(body, "body")
    data = {
        "_doc": "GNM v4.0의 기본 얼굴과 몸에서 잰 넓이(cm2). scripts/face/build_face.py가 만듭니다. faceCm2는 얼굴에서 눈 주위와 입술을 뺀 넓이입니다.",
        "model": "GNM v4.0", "faceCm2": round(area(v, t, where)), "bodyCm2": round(area(bv, bt, bgroup("skin_exterior"))),
    }
    (ROOT / "data/face.json").write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(data["faceCm2"], data["bodyCm2"], f"{out.stat().st_size // 1024}KB", {k: len(x[1]) for k, x in meshes.items()}, f"7.2mm에서 뒤집힌 면 {flipped}개")


if __name__ == "__main__":
    main(*sys.argv[1:3])
