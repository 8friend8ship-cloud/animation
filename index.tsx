/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/
import '@tailwindcss/browser';

import ReactDOM from 'react-dom/client';
import App from './App';
import {configureAnimationFlowOwner} from './bridge/flowMediaRuntime';
import {createAnimationFlowOwner} from './bridge/animationFlowOwner';
import TrendFormatBanner from './TrendFormatBanner';

configureAnimationFlowOwner(createAnimationFlowOwner());

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <>
    <TrendFormatBanner />
    <App />
  </>
);

