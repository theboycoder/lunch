import { Component } from "react";
import { BRAND, DIM, SF, TEXT } from "../../constants/theme";

/** If a page breaks, the menu stays and this says so. Going to another page clears it. */
export default class Oops extends Component {
  state = { broke: false };
  static getDerivedStateFromError() {
    return { broke: true };
  }
  componentDidCatch(error) {
    console.error(error);
  }
  render() {
    if (!this.state.broke) return this.props.children;
    return (
      <div
        role="alert"
        style={{ maxWidth: 420, margin: "0 auto", padding: "90px 24px", textAlign: "center", fontFamily: SF }}
      >
        <div style={{ fontSize: 22, fontWeight: 750, letterSpacing: "-0.02em", color: TEXT }}>This page broke</div>
        <div style={{ fontSize: 15, color: DIM, margin: "8px 0 20px" }}>Your money and your agents are fine.</div>
        <button
          onClick={() => location.reload()}
          style={{
            minHeight: 48,
            padding: "0 24px",
            border: "none",
            borderRadius: 999,
            background: BRAND,
            color: "#fff",
            fontFamily: SF,
            fontSize: 15.5,
            fontWeight: 650,
            cursor: "pointer",
          }}
        >
          Reload
        </button>
      </div>
    );
  }
}
