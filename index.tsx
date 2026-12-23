/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import '@tailwindcss/browser';

import ReactDOM from 'react-dom/client';
import App from './App';
import TrendFormatBanner from './TrendFormatBanner';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <>
    <a href="/creator.html" target="_blank" rel="noopener noreferrer" style={{display:"block",padding:"10px 16px",background:"#091421",color:"#65efcc",textAlign:"center"}}>무료 애니메이션 · 연출 후 브이튜브로 복귀 ↗</a>
    <TrendFormatBanner />
    <App />
  </>
);
