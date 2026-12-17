"""Local portrait bake for the public reveal. Requires mediapipe 0.10.21 and numpy."""
import cv2,mediapipe as mp,numpy as np,ast,pathlib,inspect
folder=pathlib.Path('references/reveal-face')
model=mp.solutions.face_mesh
closeup=None
with model.FaceMesh(static_image_mode=True,min_detection_confidence=.35) as detector:
 for name in ['front-closeup','front-mustache','side-profile']:
  img=cv2.cvtColor(cv2.imread(str(folder/f'ref-{name}.jpg')),cv2.COLOR_BGR2RGB)
  h,w,_=img.shape
  res=detector.process(img)
  if not res.multi_face_landmarks: print(name,'no landmarks');continue
  v=np.array([(p.x*w,-p.y*h,-p.z*w) for p in res.multi_face_landmarks[0].landmark])
  print(name,v[[33,263,10,152,1,234,454]].round())
  if name=='side-profile':continue
  def unit(x):return x/np.linalg.norm(x)
  x=unit(v[263]-v[33]);z=unit(np.cross(x,v[10]-v[152]));y=np.cross(z,x)
  pos=(v-(v[234]+v[454])/2)@np.array([x,y,z]).T
  pos*=.159/np.ptp(pos[:,0]);pos[:,1]-=pos[152,1]
  if name=='front-closeup':
   closeup=pos
   continue
  if closeup is not None:pos=.7*pos+.3*closeup
  # Reduce lens perspective exaggeration at the nose.
  pos[:,2]-=.28*np.maximum(0,pos[:,2]-.078)
  source=inspect.getsource(mp.solutions.face_mesh_connections)
  tess=ast.literal_eval(source.split("FACEMESH_TESSELATION = frozenset(")[1].split("])")[0]+"]")
  faces=[[tess[i][0],tess[i+1][0],tess[i+2][0]] for i in range(0,len(tess),3)]
  # Fill eyelids and lips so the projected color field spans each opening.
  for loop in [[33,246,161,160,159,158,157,173,133,155,154,153,145,144,163,7],[263,466,388,387,386,385,384,398,362,382,381,380,374,373,390,249],[78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95]]:
   for i in range(1,len(loop)-1):faces.append([loop[0],loop[i],loop[i+1]])
  points=np.column_stack([pos,v[:,0],-v[:,1]]).tolist()
  for _ in range(3):
   cache={}; refined=[]
   def mid(i,j):
    key=tuple(sorted((i,j)))
    if key not in cache:
     cache[key]=len(points);points.append([(a+b)/2 for a,b in zip(points[i],points[j])])
    return cache[key]
   for a,b,c in faces:
    d,e,f=mid(a,b),mid(b,c),mid(c,a)
    refined.extend([[a,d,f],[d,b,e],[e,c,f],[f,d,e]])
   faces=refined
  p=np.array(points)
  print(len(p));rgb=np.vstack([cv2.remap(img,chunk.astype('float32').reshape(-1,1,2),None,cv2.INTER_LINEAR).reshape(-1,3) for chunk in np.array_split(p[:,3:],4)])
  out=pathlib.Path('public/private-reveal');out.mkdir(exist_ok=True)
  with (out/'portrait.bin').open('wb') as f:
   np.array([len(p)],'<u4').tofile(f)
   p[:,:3].astype('<f4').tofile(f)
   rgb.tofile(f)
   np.array(faces,'<u2').tofile(f)
