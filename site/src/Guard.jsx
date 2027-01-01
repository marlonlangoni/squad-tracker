// Um erro numa tela não pode apagar o app inteiro. No lugar dela aparece um aviso, e tudo volta ao normal
// quando a pessoa troca de tela ou quando chegam dados novos (`resetOn`). Com `quiet`, a parte com erro só some.
import { Component } from 'react';

export default class Guard extends Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidUpdate(prev) {
    if (this.state.error && this.props.resetOn.some((x, i) => x !== prev.resetOn[i])) this.setState({ error: null });
  }
  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.quiet) return null;
    return (
      <main className="page">
        <div className="empty panel" role="alert">
          <p>Deu erro ao montar esta tela. Os dados estão guardados: recarregue ou abra outra tela.</p>
          <button type="button" className="btn-ghost" onClick={() => location.reload()}>Recarregar</button>
        </div>
      </main>
    );
  }
}
