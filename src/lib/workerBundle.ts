import mainPy from '../../worker/main.py?raw';
import featuresPy from '../../worker/features.py?raw';
import cutnetPy from '../../worker/cutnet.py?raw';
import baselineReaPy from '../../worker/baseline_rea.py?raw';
import researchModelsPy from '../../worker/research_models.py?raw';
import requirementsTxt from '../../worker/requirements.txt?raw';
import startWorkerBat from '../../worker/start-worker.bat?raw';
import workerReadmeMd from '../../worker/README.md?raw';

export interface WorkerSourceFile {
  path: string;
  label: string;
  language: string;
  content: string;
}

export const WORKER_SOURCE_FILES: WorkerSourceFile[] = [
  { path: 'main.py', label: 'main.py (FastAPI Server)', language: 'python', content: mainPy },
  { path: 'features.py', label: 'features.py (OpenCV Feature Extractor)', language: 'python', content: featuresPy },
  { path: 'cutnet.py', label: 'cutnet.py (CutNet ML + ONNX)', language: 'python', content: cutnetPy },
  { path: 'baseline_rea.py', label: 'baseline_rea.py (rea-video Adapter)', language: 'python', content: baselineReaPy },
  { path: 'research_models.py', label: 'research_models.py (P2 Research Gates)', language: 'python', content: researchModelsPy },
  { path: 'requirements.txt', label: 'requirements.txt', language: 'text', content: requirementsTxt },
  { path: 'start-worker.bat', label: 'start-worker.bat (Windows Launcher)', language: 'batch', content: startWorkerBat },
  { path: 'README.md', label: 'README.md (Setup & Codex Guide)', language: 'markdown', content: workerReadmeMd },
];
