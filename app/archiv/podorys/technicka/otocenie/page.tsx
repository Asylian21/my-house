import { ProjectNav } from '@/app/project-nav';
import { TurnStudy } from './study';
import '../../../../globals.css';
import './study.css';

export const metadata = { title: 'Dom · Otočenie kotla v technickej miestnosti', robots: { index: false } };

export default function TurnStudyPage() {
  return <div className="project-app">
    <ProjectNav active="archive" archived/>
    <TurnStudy/>
  </div>;
}
