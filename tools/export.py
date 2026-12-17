from pathlib import Path
import torch, onnx, onnxruntime as ort, numpy as np, hashlib, gzip, json, base64, zipfile,struct
import sys
# Run from a trusted local checkout of ChordMini at the revision in THIRD_PARTY.md.
sys.path.insert(0, str(Path.cwd()))
from src.models.chord_net import ChordNet
assert hashlib.sha256(Path('model.pth').read_bytes()).hexdigest() == 'ecc3de5e7b5b4affdd8e903106e11c24440631e5f43cf22d2a5975b3f160229a'
p=torch.load('model.pth',weights_only=True,map_location='cpu')
print('norm',p['normalization'], list(p['idx_to_chord'].items())[:16], flush=True)
class Net(ChordNet):
    def forward(self,x):
        return super().forward(x)[0]
net=Net(n_group=2,f_layer=3,t_layer=4,d_layer=3)
net.load_state_dict(p['model_state_dict'])
net.eval()
torch.set_num_threads(2)
torch.backends.mha.set_fastpath_enabled(False)
x=torch.randn(1,108,144)
torch.onnx.export(net,x,'net.onnx',opset_version=17,dynamo=False,do_constant_folding=False,input_names=['features'],output_names=['logits'])
session=ort.InferenceSession('net.onnx',providers=['CPUExecutionProvider'])
y=session.run(None,{'features':x.numpy()})[0]
print('max diff',np.max(abs(y-net(x).detach().numpy())))
raw=Path('model.pth').read_bytes()
model=Path('net.onnx').read_bytes()
chunks=[]
z=zipfile.ZipFile('model.pth')
lookup={}
for i in z.infolist():
 if '/data/' not in i.filename: continue
 o=i.header_offset+30+sum(struct.unpack_from('<HH',raw,i.header_offset+26))
 lookup[z.read(i)]=o
offset=0
for t in onnx.load('net.onnx').graph.initializer:
 b=t.raw_data
 if not b:continue
 # Locate bytes within the serialized TensorProto, never match arbitrary data for short scalars.
 tb=t.SerializeToString()
 start=model.index(tb,offset)+tb.rindex(b)
 offset=start+len(b)
 chunks.append([start,lookup[b],len(b)])
gaps=[];prev=0
for start,o,l in chunks:
 gaps.append(model[prev:start]);prev=start+l
gaps.append(model[prev:])
skeleton=gzip.compress(b''.join(gaps),mtime=0)
print('bytes',len(skeleton),'chunks',len(chunks))
digest=lambda b:hashlib.sha256(b).hexdigest()
payload=dict(data=base64.b64encode(skeleton).decode(),length=len(model),chunks=chunks,checkpoint=digest(raw),graph=digest(model),mean=float(p['normalization']['mean']),std=float(p['normalization']['std']),vocab=[p['idx_to_chord'][i] for i in range(170)])
Path('chordnet.json').write_text(json.dumps(payload,separators=(',',':')))

