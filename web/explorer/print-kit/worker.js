import {printableCube} from './model.js';

self.onmessage=async ({data})=>{
  try{self.postMessage({file:await printableCube(data)});}
  catch(error){self.postMessage({error:error.message});}
};
