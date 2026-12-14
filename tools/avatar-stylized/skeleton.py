"""The MakeHuman skeleton (69 joints) of the older creator's bases, as plain numpy: node hierarchy, local TRS, world matrices,
linear blend skinning and per-bone rotations about the joint. Used to fit that skeleton (and with it the 13 shared animation
clips) to a stylized body."""
import numpy as np
from scipy.spatial.transform import Rotation as R

from glbio import Glb


def trs_matrix(t, q, s):
    m = np.eye(4)
    m[:3, :3] = R.from_quat(q).as_matrix() @ np.diag(s)
    m[:3, 3] = t
    return m


class Skeleton:
    def __init__(self, glb_path):
        g = Glb(glb_path)
        self.g = g
        doc = g.doc
        skin = doc['skins'][0]
        self.nodes = [i for i, n in enumerate(doc['nodes']) if 'mesh' not in n]
        self.joint_nodes = skin['joints']
        self.names = [doc['nodes'][j]['name'] for j in self.joint_nodes]
        self.index = {n: i for i, n in enumerate(self.names)}
        parent = {}
        for i, n in enumerate(doc['nodes']):
            for c in n.get('children', []):
                parent[c] = i
        node_to_joint = {nj: k for k, nj in enumerate(self.joint_nodes)}
        self.parent = np.array([node_to_joint.get(parent.get(nj, -1), -1) for nj in self.joint_nodes])
        # every joint's parent is a joint, or (for the root) an untransformed 'Armature' node
        for k, nj in enumerate(self.joint_nodes):
            p = parent.get(nj)
            if p is not None and p not in node_to_joint:
                pn = doc['nodes'][p]
                assert not any(key in pn for key in ('matrix', 'translation', 'rotation', 'scale')), f'joint {self.names[k]} has a moved non-joint parent'
        n = len(self.names)
        self.t = np.zeros((n, 3))
        self.q = np.zeros((n, 4))
        self.s = np.ones((n, 3))
        for k, nj in enumerate(self.joint_nodes):
            node = doc['nodes'][nj]
            if 'matrix' in node:
                m = np.array(node['matrix']).reshape(4, 4).T
                self.t[k] = m[:3, 3]
                self.q[k] = R.from_matrix(m[:3, :3]).as_quat()
            else:
                self.t[k] = node.get('translation', [0, 0, 0])
                self.q[k] = node.get('rotation', [0, 0, 0, 1])
                self.s[k] = node.get('scale', [1, 1, 1])
        self.order = self._topo()
        self.ibm = g.accessor(skin['inverseBindMatrices']).astype(np.float64).reshape(-1, 4, 4).transpose(0, 2, 1)

    def _topo(self):
        out, seen = [], set()

        def visit(k):
            if k in seen:
                return
            if self.parent[k] >= 0:
                visit(self.parent[k])
            seen.add(k)
            out.append(k)
        for k in range(len(self.names)):
            visit(k)
        return out

    def copy(self):
        c = object.__new__(Skeleton)
        c.__dict__.update(self.__dict__)
        c.t, c.q, c.s = self.t.copy(), self.q.copy(), self.s.copy()
        return c

    def world(self):
        w = np.zeros((len(self.names), 4, 4))
        for k in self.order:
            m = trs_matrix(self.t[k], self.q[k], self.s[k])
            w[k] = m if self.parent[k] < 0 else w[self.parent[k]] @ m
        return w

    def append_joints(self, names, parents):
        """Adds joints at the END of the joint list (so every existing joint keeps its index, and the wardrobe items built on the first 69
        joints stay valid): identity rotation, zero offset; place them with set_world_positions."""
        for name, pname in zip(names, parents):
            self.names.append(name)
            self.index[name] = len(self.names) - 1
            self.parent = np.append(self.parent, self.index[pname])
            self.t = np.vstack([self.t, np.zeros(3)])
            self.q = np.vstack([self.q, [0.0, 0.0, 0.0, 1.0]])
            self.s = np.vstack([self.s, np.ones(3)])
        self.order = self._topo()
        return self

    def joint_positions(self):
        return self.world()[:, :3, 3]

    def rotate_world(self, name, rot):
        """Turns a bone (and everything below it) by the world-space rotation `rot` (3x3) about its own joint."""
        k = self.index[name]
        w = self.world()
        rp = w[self.parent[k], :3, :3] if self.parent[k] >= 0 else np.eye(3)
        rj = w[k, :3, :3]
        new_local = np.linalg.inv(rp) @ rot @ rj
        self.q[k] = R.from_matrix(new_local).as_quat()

    def set_world_positions(self, pos):
        """Moves every joint to `pos` (n x 3, world) keeping the current world rotations."""
        w = self.world()
        for k in self.order:
            if self.parent[k] < 0:
                self.t[k] = pos[k]
            else:
                # the parent's world rotation is unchanged, its place is the new one
                p = self.parent[k]
                self.t[k] = np.linalg.solve(w[p, :3, :3], pos[k] - pos[p])
        return self

    def skin(self, rest_pos, joints, weights, rest_world=None):
        """Linear blend skinning of `rest_pos` (bound at this skeleton's inverse bind matrices) into the current pose."""
        w = self.world()
        mats = w @ self.ibm if rest_world is None else w @ np.linalg.inv(rest_world)
        hp = np.concatenate([rest_pos, np.ones((len(rest_pos), 1))], 1)
        out = np.zeros((len(rest_pos), 3))
        for k in range(joints.shape[1]):
            m = mats[joints[:, k]]
            out += weights[:, k:k + 1] * np.einsum('nij,nj->ni', m, hp)[:, :3]
        return out


def rotation_between(a, b):
    """Smallest rotation (3x3) turning direction a onto direction b."""
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3) if c > 0 else R.from_rotvec(np.pi * np.array([1.0, 0, 0])).as_matrix()
    vx = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + vx + vx @ vx * (1 / (1 + c))


def load_fitted(sk, d):
    """Applies a fitted skeleton (`skel.npz` of the build) to a Skeleton read from the MakeHuman base: the extra joints (toes) are
    appended first, then every joint's local transform is taken from the file."""
    if 'extra_names' in d and len(d['extra_names']):
        sk.append_joints([str(x) for x in d['extra_names']], [str(x) for x in d['extra_parents']])
    sk.t, sk.q, sk.s = d['t'], d['q'], d['s']
    return sk
