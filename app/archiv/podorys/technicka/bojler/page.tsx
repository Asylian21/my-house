import { ProjectNav } from '@/app/project-nav';
import Link from '@/app/project-link';
import { Archive } from 'lucide-react';
import { BoilerCorner } from './study';
import '../../../../globals.css';
import '../study.css';
import './study.css';

export const metadata = { title:'Dom · Bojler pri kuchyni' };

export default function HotWaterPage(){
  return <div className="project-app core-page hw-page">
    <ProjectNav active="archive" archived/>
    <main className="core-study">
      <Link className="core-back" href="/archiv/podorys/technicka?passage=1"><Archive size={15}/> Technická miestnosť</Link>
      <BoilerCorner/>
    </main>
  </div>;
}
