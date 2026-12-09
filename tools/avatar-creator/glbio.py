"""Minimal GLB reader/writer (numpy) for the avatar-creator pipeline. Reads accessors (dense and sparse), writes new GLBs."""
import json
import struct

import numpy as np

COMP = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NCOMP = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


class Glb:
    def __init__(self, path):
        data = open(path, 'rb').read()
        jlen, _ = struct.unpack('<II', data[12:20])
        self.doc = json.loads(data[20:20 + jlen])
        off = 20 + jlen
        blen, _ = struct.unpack('<II', data[off:off + 8])
        self.bin = data[off + 8:off + 8 + blen]

    def view(self, i):
        v = self.doc['bufferViews'][i]
        o = v.get('byteOffset', 0)
        return self.bin[o:o + v['byteLength']], v.get('byteStride')

    def accessor(self, i):
        a = self.doc['accessors'][i]
        dt = COMP[a['componentType']]
        n = NCOMP[a['type']]
        count = a['count']
        if 'bufferView' in a:
            raw, stride = self.view(a['bufferView'])
            o = a.get('byteOffset', 0)
            item = np.dtype(dt).itemsize * n
            if stride and stride != item:
                arr = np.frombuffer(raw, dtype=np.uint8)
                out = np.empty((count, n), dtype=dt)
                for k in range(count):
                    out[k] = np.frombuffer(raw[o + k * stride:o + k * stride + item], dtype=dt)
            else:
                out = np.frombuffer(raw[o:o + count * item], dtype=dt).reshape(count, n).copy()
        else:
            out = np.zeros((count, n), dtype=dt)
        if 'sparse' in a:
            sp = a['sparse']
            iraw, _ = self.view(sp['indices']['bufferView'])
            idx = np.frombuffer(iraw[sp['indices'].get('byteOffset', 0):], dtype=COMP[sp['indices']['componentType']])[:sp['count']]
            vraw, _ = self.view(sp['values']['bufferView'])
            vals = np.frombuffer(vraw[sp['values'].get('byteOffset', 0):], dtype=dt)[:sp['count'] * n].reshape(-1, n)
            out[idx.astype(np.int64)] = vals
        if a.get('normalized'):
            out = out.astype(np.float32) / float(np.iinfo(dt).max)
        return out

    def image_bytes(self, image_index):
        img = self.doc['images'][image_index]
        raw, _ = self.view(img['bufferView'])
        return raw, img.get('mimeType', 'image/png')


class GlbWriter:
    """Builds a GLB from a glTF JSON skeleton plus binary chunks added through add()."""

    def __init__(self, doc):
        self.doc = doc
        self.doc['buffers'] = [{'byteLength': 0}]
        self.doc['bufferViews'] = []
        self.doc['accessors'] = []
        self.chunks = []
        self.size = 0

    def _view(self, data: bytes, target=None, stride=None):
        pad = (4 - self.size % 4) % 4
        if pad:
            self.chunks.append(b'\0' * pad)
            self.size += pad
        v = {'buffer': 0, 'byteOffset': self.size, 'byteLength': len(data)}
        if target:
            v['target'] = target
        if stride:
            v['byteStride'] = stride
        self.doc['bufferViews'].append(v)
        self.chunks.append(data)
        self.size += len(data)
        return len(self.doc['bufferViews']) - 1

    def raw_view(self, data: bytes):
        return self._view(data)

    def add_padded_vec3(self, arr4, target=34962, normalized=True):
        """A VEC3 of 1-byte components stored with a 4-byte stride (glTF vertex alignment); arr4 has shape (n, 4)."""
        arr4 = np.ascontiguousarray(arr4)
        ctype = {np.dtype(np.int8): 5120, np.dtype(np.uint8): 5121}[arr4.dtype]
        view = self._view(arr4.tobytes(), target, stride=4)
        acc = {'bufferView': view, 'componentType': ctype, 'count': int(arr4.shape[0]), 'type': 'VEC3'}
        if normalized:
            acc['normalized'] = True
        self.doc['accessors'].append(acc)
        return len(self.doc['accessors']) - 1

    def add(self, arr, kind, target=None, minmax=False, normalized=False):
        arr = np.ascontiguousarray(arr)
        ctype = {np.dtype(np.float32): 5126, np.dtype(np.uint32): 5125, np.dtype(np.uint16): 5123, np.dtype(np.uint8): 5121, np.dtype(np.int16): 5122, np.dtype(np.int8): 5120}[arr.dtype]
        view = self._view(arr.tobytes(), target)
        count = arr.shape[0] if kind != 'SCALAR' or arr.ndim > 0 else 1
        acc = {'bufferView': view, 'componentType': ctype, 'count': int(count), 'type': kind}
        if normalized:
            acc['normalized'] = True
        if minmax:
            a2 = arr.reshape(count, -1)
            acc['min'] = [float(x) for x in a2.min(axis=0)]
            acc['max'] = [float(x) for x in a2.max(axis=0)]
        self.doc['accessors'].append(acc)
        return len(self.doc['accessors']) - 1

    def add_sparse(self, count, idx, vals, kind='VEC3'):
        """A sparse float accessor (zeros everywhere except idx)."""
        idx = np.ascontiguousarray(idx.astype(np.uint32 if count > 65535 else np.uint16))
        vals = np.ascontiguousarray(vals.astype(np.float32))
        iv = self._view(idx.tobytes())
        vv = self._view(vals.tobytes())
        acc = {'componentType': 5126, 'count': int(count), 'type': kind,
               'sparse': {'count': int(len(idx)), 'indices': {'bufferView': iv, 'componentType': 5125 if idx.dtype == np.uint32 else 5123}, 'values': {'bufferView': vv}}}
        if len(idx):
            acc['min'] = [float(x) for x in vals.min(axis=0)]
            acc['max'] = [float(x) for x in vals.max(axis=0)]
        else:
            acc['min'] = [0.0, 0.0, 0.0]
            acc['max'] = [0.0, 0.0, 0.0]
        self.doc['accessors'].append(acc)
        return len(self.doc['accessors']) - 1

    def write(self, path):
        body = b''.join(self.chunks)
        body += b'\0' * ((4 - len(body) % 4) % 4)
        self.doc['buffers'][0]['byteLength'] = len(body)
        js = json.dumps(self.doc, separators=(',', ':')).encode()
        js += b' ' * ((4 - len(js) % 4) % 4)
        total = 12 + 8 + len(js) + 8 + len(body)
        with open(path, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, total))
            f.write(struct.pack('<II', len(js), 0x4E4F534A))
            f.write(js)
            f.write(struct.pack('<II', len(body), 0x004E4942))
            f.write(body)
