import { Download } from "lucide-react";
import { Link } from "react-router-dom";

import zatanna from "../../assets/site/zatanna.webp";
import "./site.css";

/** Banner da estante no site, com o caminho para os aplicativos. */
export default function Welcome() {
  return (
    <section className="site-panel site-welcome" aria-labelledby="boas-vindas">
      <div className="site-copy">
        <h2 id="boas-vindas">Que bom ter você por aqui.</h2>
        <p>No aplicativo, suas histórias abrem até sem internet.</p>
        <Link to="/download" className="site-button site-gold">
          <Download aria-hidden="true" size={18} />
          Baixar o aplicativo
        </Link>
      </div>
      <div className="site-stage">
        <img src={zatanna} alt="" width={1500} height={1722} className="site-zatanna" />
      </div>
    </section>
  );
}
