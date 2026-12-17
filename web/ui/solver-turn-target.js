// The smart-cube destination and the visible Solver tab are independent.
export function setSolverTurnTarget(button,target){
  button.setAttribute('aria-pressed',String(target));
  button.textContent=target?'Turns: Target Cube':'Turns: Start Cube';
}
