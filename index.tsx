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
    <a href="/creator.html" target="_blank" rel="noopener noreferrer" style={{display:"block",padding:"10px 16px",background:"#091421",color:"#65efcc",textAlign:"center"}}>존슨 영상 편집실 · JSON 불러오기 ↗</a>
    <TrendFormatBanner />
    <App />
  </>
);
