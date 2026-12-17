import {saveDocument,saveStatus} from '../platform/documents.js';
export async function copyReport(text,field){
  try{await navigator.clipboard.writeText(text);return 'Report copied.';}
  catch{
    field.hidden=false;field.value=text;field.focus();field.select();
    return 'Text selected. Use your device’s Copy command.';
  }
}
export async function saveReport(text,filename){
  return saveStatus(await saveDocument(text,filename));
}
export const ms=value=>Number.isFinite(value)?value.toFixed(1)+' ms':'—';
export const mib=value=>Number.isFinite(value)?(value/1048576).toFixed(1)+' MiB':'unavailable';
