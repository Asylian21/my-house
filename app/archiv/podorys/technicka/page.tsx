import type { DesignPageProps } from '@/app/active-design-route';
import { ProjectNav } from '@/app/project-nav';
import Link from '@/app/project-link';
import { Archive } from 'lucide-react';
import { CORE_CAMERAS, CORE_VIEWS } from '@/lib/archive/technical-room-study';
import { TechnicalStudy } from './study';
import '../../../globals.css';
import './study.css';

export const metadata = { title: 'Dom · Kotol a zásobník peliet' };

export default async function TechnicalStudyPage({ searchParams }: DesignPageProps) {
  const params = await searchParams;
  const initialView = CORE_VIEWS.find(key => key === params.layout) ?? 'wider';
  const initialCamera = CORE_CAMERAS.find(key => key === params.camera) ?? (params.camera==='desk'?'service':'overview');
  return <div className="project-app core-page">
    <ProjectNav active="archive" archived/>
    <main className="core-study">
      <Link className="core-back" href="/archiv"><Archive size={15}/> Dispozičné štúdie</Link>
      <TechnicalStudy initialView={initialView} initialRack={params.rack !== 'off'}
        initialPassage={params.passage==='1'} initial3D={params.view === '3d'} initialCamera={initialCamera} initialKeepWc={params.wc==='full'}/>
    </main>
  </div>;
}
