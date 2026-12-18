// Load the single existing V-tube owner on a configured local host.
import path from 'node:path';
import {pathToFileURL} from 'node:url';
export async function animationFlowOwnerPlugin() {
  const root=process.env.HD_FLOW_OWNER_ROOT;
  if(!root) return {name:'hd-flow-owner-unconfigured'};
  if(!path.isAbsolute(root)) throw new Error('HD_FLOW_OWNER_ROOT_ABSOLUTE_REQUIRED');
  const module=await import(/* @vite-ignore */ pathToFileURL(path.join(root,'integrations','flow-chrome',
    'flow-owner-vite-plugin-v1.mjs')).href);
  return module.flowOwnerVitePlugin();
}
