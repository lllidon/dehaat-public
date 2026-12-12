import {defineConfig,loadEnv} from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig(({mode})=>{
 const env=loadEnv(mode,'.','');
 const coreTarget=env.CORE_API_PROXY_TARGET||'http://127.0.0.1:3124';
 return {plugins:[react()],server:{port:5173,strictPort:true,proxy:{'/api':{target:coreTarget,changeOrigin:true}}},preview:{port:4173,strictPort:true,proxy:{'/api':{target:coreTarget,changeOrigin:true}}}};
});
