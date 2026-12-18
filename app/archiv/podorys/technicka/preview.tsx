import { useEffect, useRef, useState } from 'react';
import type { CameraView, CoreStudy } from '@/lib/archive/technical-room-study';
import type { StudyRenderer } from './renderer';

export function RoomPreview({ study, camera, open, showPlan }: { study: CoreStudy; camera: CameraView; open: boolean; showPlan: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const control = useRef<StudyRenderer | null>(null);
  const [frame,setFrame] = useState<{ study: CoreStudy; camera: CameraView } | 'unavailable'>();
  const status = frame === 'unavailable' ? 'unavailable' :
    frame?.study === study && frame.camera === camera ? 'ready' : 'loading';

  useEffect(() => () => {
    control.current?.dispose();
    control.current = null;
  }, []);
  useEffect(() => {
    let closed = false;
    const element = canvas.current!;
    import('./renderer').then(async ({ mountPreview }) => {
      if (closed) return;
      control.current ??= mountPreview(element);
      await control.current.show(study, camera, open);
      if (!closed) setFrame({ study, camera });
    }).catch(error => {
      if (closed) return;
      console.error('Nenačítaný 3D pohľad technickej miestnosti', error);
      setFrame('unavailable');
    });
    return () => { closed = true; };
  }, [study, camera, open]);

  return <div className="core-model" data-state={status} data-camera={camera}>
    <canvas ref={canvas} aria-label="Priestorový model technickej miestnosti, WC a kúpeľne"/>
    {status==='loading' && <p className="core-status" role="status">Pripravujem priestorový pohľad…</p>}
    {status==='unavailable' && <div className="core-status" role="alert">3D pohľad sa v tomto prehliadači nepodarilo načítať.
      <button type="button" onClick={showPlan}>Späť na pôdorys</button>
    </div>}
  </div>;
}
