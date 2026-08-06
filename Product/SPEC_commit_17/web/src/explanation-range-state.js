export function createExplanationRangeState() {
  return { hovered: null, selected: null };
}

export function reduceExplanationRangeState(state, action) {
  switch (action.type) {
    case "enter":
      return { ...state, hovered: action.card };
    case "leave":
      return state.hovered === action.card ? { ...state, hovered: null } : state;
    case "activate":
      return {
        hovered: null,
        selected: action.selectable && state.selected !== action.card ? action.card : null,
      };
    case "invalidate":
      return state.selected === action.card ? { ...state, selected: null } : state;
    case "clear":
      return { hovered: null, selected: null };
    default:
      return state;
  }
}

export function activeExplanationCard(state) {
  return state.hovered || state.selected;
}
