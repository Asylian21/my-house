import Link from '@/app/project-link';
import { ArrowLeft } from 'lucide-react';
import { ProjectNav } from '@/app/project-nav';
import { HeatPumpStudy } from './study';
import '../../../globals.css';
import './study.css';

export const metadata = { title: 'Dom · Tepelné čerpadlo a väčšia pracovňa' };

export default function HeatPumpStudyPage() {
  return (
    <div className="project-app">
      <ProjectNav active="archive" />
      <main className="project-content heat-study">
        <Link className="heat-study-back" href="/archiv"><ArrowLeft size={15} /> Dispozičné štúdie</Link>
        <header className="heat-study-header">
          <h1>Tepelné čerpadlo a väčšia pracovňa</h1>
          <p>Porovnanie kúpeľne, samostatného WC a technickej miestnosti vo východnom krídle domu.</p>
        </header>
        <HeatPumpStudy />
      </main>
    </div>
  );
}
