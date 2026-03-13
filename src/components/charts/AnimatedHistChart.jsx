import { XLM_LOGO } from '../../constants/config';
import LiveChart from './LiveChart';

export default function AnimatedHistChart({allPts, openP}) {
  return <LiveChart data={allPts} openPrice={openP} logoB64={XLM_LOGO} onTargetDir={()=>{}}/>;
}
