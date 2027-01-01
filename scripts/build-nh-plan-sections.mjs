/**
 * Genera bloques equipo + 5 pasos por plan y los inyecta en landings Barcelona.
 * Uso: node scripts/build-nh-plan-sections.mjs
 */
import fs from "fs";
import path from "path";

const ROOT = path.resolve(import.meta.dirname, "..");

const PLANS = {
  digital: {
    kicker: "Plan 100 % digital · España (página Barcelona)",
    headIntro:
      "Mismos honorarios en 39 ciudades. En Barcelona: Nueva Habitat cualifica compradores, agenda visitas en tus franjas y tú abres la puerta.",
    priceBannerStrong: "1.999 € + IVA",
    priceBannerText:
      "Honorarios fijos · <strong>50 % al contratar</strong> (Stripe) y <strong>50 % en escritura</strong>. Cobertura nacional; esta landing profundiza en Barcelona.",
    badge: "Incluido · 1.999 € + IVA",
    capLabel: "Venta 100 % digital · Nueva Habitat",
    pagoBox:
      "Primer <strong>50 %</strong> al contratar activa valoración, anuncio y gestión de visitas. Segundo <strong>50 %</strong> en escritura. Sin comisión % sobre el precio del piso.",
    honorarioBullet: "Honorarios 1.999 € + IVA (50 % + 50 %)",
    equipoCierre:
      "En el plan digital conoces a Sebastián y Daniel: te cualifican compradores, agendan en tu calendario y cierran la operación con el mismo trato que en notaría.",
    steps: [
      {
        visualFirst: false,
        title: "Contratas el plan digital: valoración y reportaje",
        lead: "Firmas online, pagas el primer 50 % y abrimos expediente con valoración y foto/vídeo.",
        img: "imagenes/pexels-fotografiagmazg-10050066.jpg",
        imgAlt: "Reportaje fotográfico venta digital Barcelona",
        cap: "Valoración + foto y vídeo · panel activado",
        how: [
          "Contrato digital y primer 50 % con Stripe.",
          "Valoración con comparables en tu barrio.",
          "Sesión foto y vídeo para el anuncio.",
          "Documentación inicial en el panel vendedor.",
        ],
        checks: ["Panel desde el día uno", "Precio fijo cerrado", "Sin comisión %"],
      },
      {
        visualFirst: true,
        title: "Publicación y cualificación de compradores",
        lead: "Idealista, pisos.com y cartera NH: solo pasan al siguiente paso quienes tienen solvencia real.",
        img: "imagenes/portales/idealista.jpg",
        imgAlt: "Publicación en portales inmobiliarios",
        cap: "Idealista · pisos.com · demanda NH",
        how: [
          "Redacción del anuncio y publicación en portales.",
          "Difusión a compradores de la plataforma Nueva Habitat.",
          "Revisión de hipoteca, liquidez o intención seria.",
          "Rechazamos curiosos antes de ocupar tu tiempo.",
        ],
        checks: ["Filtro financiero", "Más ofertas serias", "Cartera propia"],
      },
      {
        visualFirst: false,
        title: "Visitas: NH agenda en el calendario que te viene bien",
        lead: "Nosotros cualificamos, concertamos la cita y bloqueamos en el panel los días y horas que marcas. Tú abres la puerta.",
        img: "imagenes/alquiler-proceso-04-panel-propietario.jpg",
        imgAlt: "Calendario de visitas en panel vendedor",
        cap: "Franjas horarias · citas confirmadas",
        how: [
          "Indicas en el panel cuándo puedes recibir visitas.",
          "NH llama al comprador y confirma solvencia e interés.",
          "Agendamos en calendario compartido: sin sorpresas de última hora.",
          "Tras la visita, feedback y posibles ofertas en el panel.",
        ],
        checks: ["Tú controlas el horario", "Solo visitas filtradas", "Gestión NH de citas"],
      },
      {
        visualFirst: true,
        title: "Oferta, reserva y arras",
        lead: "Negociamos contigo, preparamos reserva y arras con firma electrónica cuando toque.",
        img: "imagenes/contrato1.jpg",
        imgAlt: "Contrato de arras venta vivienda",
        cap: "Negociación · FIRMACERT",
        how: [
          "Análisis de ofertas y recomendación de respuesta.",
          "Preparación de reserva y arras legibles.",
          "Coordinación con el comprador en trámites previos.",
          "Daniel o Sebastián en las fases que más asustan.",
        ],
        checks: ["Sin letra pequeña", "Arras en panel", "Comprador guiado"],
      },
      {
        visualFirst: false,
        title: "Documentación y escritura",
        lead: "Checklist documental, banco, gestoría y notaría hasta el segundo 50 % en escritura.",
        img: "imagenes/alquiler-proceso-03-expediente-documentacion.jpg",
        imgAlt: "Expediente documentación hasta escritura",
        cap: "Panel · notaría · cierre",
        how: [
          "Lista documental vendedor y seguimiento de plazos.",
          "Coordinación con hipoteca del comprador si aplica.",
          "Cita notarial y presencia del equipo cuando hace falta.",
          "Segundo 50 % de honorarios al firmar la escritura.",
        ],
        checks: ["Expediente único", "Hasta las llaves", "Honorarios fijos"],
      },
    ],
  },
  comercial: {
    kicker: "Digital + comercial · Barcelona",
    headIntro:
      "Igual que el plan digital en expediente y cualificación, con un comercial NH que enseña el piso: pack de 20 visitas incluido.",
    priceBannerStrong: "2.500 € + IVA",
    priceBannerText:
      "Servicio integral digital + comercial en <strong>Barcelona ciudad</strong>. Se paga el día de la <strong>escritura pública</strong> · pack <strong>20 visitas</strong> (+20 por 450 € + IVA).",
    badge: "Incluido · 2.500 € + IVA",
    capLabel: "Digital + comercial · Nueva Habitat",
    pagoBox:
      "Honorarios <strong>2.500 € + IVA</strong> el día de la <strong>escritura pública</strong>. Misma cualificación y agenda NH; el comercial abre y presenta el piso.",
    honorarioBullet: "Honorarios 2.500 € + IVA el día de la escritura",
    equipoCierre:
      "Plan a 2.500 € + IVA: Sebastián y Daniel cualifican compradores y el comercial NH ejecuta las visitas en Barcelona.",
    steps: [
      {
        visualFirst: false,
        title: "Contratas: valoración y reportaje fotográfico con vídeo",
        lead: "Firmas el plan, valoramos y preparamos el reportaje antes de publicar.",
        img: "imagenes/pexels-fotografiagmazg-10050066.jpg",
        imgAlt: "Reportaje fotográfico y vídeo",
        cap: "Valoración + foto y vídeo",
        how: [
          "Contratación plan digital + comercial.",
          "Valoración y precio de salida acordado.",
          "Fotografía profesional y vídeo.",
          "Panel vendedor activado.",
        ],
        checks: ["Panel desde el día uno", "Reportaje incluido", "Pago en escritura"],
      },
      {
        visualFirst: true,
        title: "Portales y cualificación (como el digital)",
        lead: "Publicamos y filtramos compradores de la plataforma NH antes de cualquier visita.",
        img: "imagenes/portales/idealista.jpg",
        imgAlt: "Idealista y pisos.com",
        cap: "Portales + cartera NH",
        how: [
          "Anuncio en Idealista y pisos.com.",
          "Cartera de demanda cualificada.",
          "Solo avanzan compradores con solvencia revisada.",
          "NH concertará fecha con tu disponibilidad.",
        ],
        checks: ["Mismo filtro que digital", "Menos visitas vacías", "Demanda NH"],
      },
      {
        visualFirst: false,
        title: "Pack 20 visitas con comercial NH en el piso",
        lead: "Un comercial enseña el inmueble; nosotros agendamos con compradores ya filtrados. Tú no tienes que abrir en cada cita.",
        img: "imagenes/inmobiliario5.jpg",
        imgAlt: "Comercial Nueva Habitat en visita",
        cap: "Hasta 20 visitas incluidas",
        how: [
          "Coordinamos agenda contigo y con el comprador.",
          "Comercial NH presenta el piso y envía informe al panel.",
          "Pack extra de 20 visitas por 450 € + IVA si lo necesitas.",
          "Seguimiento de interés y ofertas.",
        ],
        checks: ["20 visitas incluidas", "Comercial en Barcelona", "Informe tras visita"],
      },
      {
        visualFirst: true,
        title: "Reserva, arras y trámites",
        lead: "Reserva y contrato de arras con rigor jurídico y seguimiento hasta escritura.",
        img: "imagenes/contrato1.jpg",
        imgAlt: "Arras y reserva",
        cap: "Reserva · arras · FIRMACERT",
        how: [
          "Negociación de la oferta.",
          "Arras con firma electrónica cuando proceda.",
          "Acompañamiento al comprador.",
          "Equipo con experiencia en cierres.",
        ],
        checks: ["Arras centralizadas", "Asesor al comprador", "Dos paneles"],
      },
      {
        visualFirst: false,
        title: "Documentación y escritura con éxito",
        lead: "Gestoría, banco, notaría y pago del plan el día de la escritura.",
        img: "imagenes/danieljuan/equipo-notaria-llaves.jpg",
        imgAlt: "Cierre en notaría entrega de llaves",
        cap: "Escritura pública",
        how: [
          "Checklist documental en panel.",
          "Coordinación con banco del comprador.",
          "Cita notarial y cierre.",
          "Honorarios 2.500 € + IVA en escritura.",
        ],
        checks: ["Hasta notaría", "Comprador asesorado", "Tarifa plana"],
      },
    ],
  },
  integral: {
    kicker: "Venta integral · Barcelona",
    headIntro:
      "Similar al servicio clásico de agencia: agente NH en visitas y negociación, con honorarios fijos de 3.500 € + IVA al vendedor (50 % + 50 %).",
    priceBannerStrong: "3.500 € + IVA",
    priceBannerText:
      "<strong>3.500 € + IVA</strong> vendedor y <strong>5.000 € + IVA</strong> comprador · <strong>50 % al contratar</strong> y <strong>50 % en escritura</strong> en cada parte. Equipo Daniel o Sebastián. Barcelona y área metropolitana.",
    badge: "Incluido · 3.500 € + IVA",
    capLabel: "Venta integral · Nueva Habitat",
    pagoBox:
      "Honorarios <strong>3.500 € + IVA</strong>: primer <strong>50 %</strong> al contratar y segundo <strong>50 %</strong> en escritura. Servicio integral con agente NH, no comisión %.",
    honorarioBullet: "Honorarios 3.500 € + IVA (50 % contrato + 50 % escritura)",
    equipoCierre:
      "La venta integral es el plan con agente en cada visita a precio reducido: mismo compromiso de Sebastián y Daniel hasta notaría.",
    steps: [
      {
        visualFirst: false,
        title: "Contratas la venta integral: valoración y marketing",
        lead: "Contrato, primer 50 % y puesta en marcha del expediente con reportaje profesional.",
        img: "imagenes/inmobiliario1.jpg",
        imgAlt: "Valoración venta integral Barcelona",
        cap: "Valoración + estrategia de precio",
        how: [
          "Registro plan integral y 50 % Stripe.",
          "Informe de mercado y precio consensuado.",
          "Foto, vídeo y textos del anuncio.",
          "Gestor dedicado (Daniel o Sebastián).",
        ],
        checks: ["Agente NH asignado", "Precio fijo 3.500 €", "Panel activo"],
      },
      {
        visualFirst: true,
        title: "Portales, cartera y cualificación",
        lead: "Máxima difusión con filtro previo: mismos estándares que el plan clásico, otro importe de honorarios.",
        img: "imagenes/portales/pisos-com.png",
        imgAlt: "Publicación pisos.com e Idealista",
        cap: "Difusión + filtro",
        how: [
          "Idealista, pisos.com y cartera NH.",
          "Compradores con hipoteca o liquidez OK.",
          "Estrategia de precio y seguimiento de mercado.",
          "Feedback semanal en panel.",
        ],
        checks: ["Cartera activa", "Sin curiosos", "Estrategia de precio"],
      },
      {
        visualFirst: false,
        title: "Visitas con agente NH (no solo un comercial)",
        lead: "Daniel o Sebastián presentan el piso, negocian feedback y te asesoran en cada oferta.",
        img: "imagenes/interior2.jpg",
        imgAlt: "Agente Nueva Habitat en visita",
        cap: "Agente en visitas cualificadas",
        how: [
          "NH agenda citas en tus franjas horarias.",
          "Agente fundador o gestor senior en la visita.",
          "Informe y negociación activa con compradores.",
          "Tú delegas la puerta sin perder control en panel.",
        ],
        checks: ["Agente en cada visita", "Negociación NH", "Calendario compartido"],
      },
      {
        visualFirst: true,
        title: "Arras, ofertas y coordinación jurídica",
        lead: "Gestión de ofertas, reserva y arras con el mismo equipo que llevó las visitas.",
        img: "imagenes/contrato1.jpg",
        imgAlt: "Gestión arras venta integral",
        cap: "Arras · ofertas · FIRMACERT",
        how: [
          "Análisis de ofertas y contraofertas.",
          "Arras y reserva con claridad para ambas partes.",
          "Comunicación constante vendedor-comprador.",
          "Documentación en panel en tiempo real.",
        ],
        checks: ["Negociación activa", "Arras claras", "Sin sorpresas"],
      },
      {
        visualFirst: false,
        title: "Escritura y segundo 50 %",
        lead: "Acompañamiento en notaría y cobro final de honorarios al cerrar.",
        img: "imagenes/danieljuan/equipo-reunion.jpg",
        imgAlt: "Reunión documentación previa a notaría",
        cap: "Hasta escritura",
        how: [
          "Checklist notarial vendedor y comprador.",
          "Coordinación banco y gestoría.",
          "Presencia del equipo en cierre cuando toca.",
          "Segundo 50 % en escritura.",
        ],
        checks: ["Cierre acompañado", "Honorarios fijos", "Operación cerrada"],
      },
    ],
  },
  reparto: {
    kicker: "Reparto honorarios 50 / 50",
    headIntro:
      "Mismo nivel de servicio que la venta clásica de intermediación, repartiendo el honorario fijo: 3.000 € + IVA cada parte.",
    priceBannerStrong: "3.000 € + 3.000 € + IVA",
    priceBannerText:
      "Total <strong>6.000 € + IVA</strong> de intermediación · mitad vendedor y mitad comprador. Lo dejamos claro en contrato y en el anuncio.",
    badge: "Reparto 50 / 50",
    capLabel: "Honorarios compartidos · Nueva Habitat",
    pagoBox:
      "En contrato: <strong>3.000 € + IVA</strong> en la operación del vendedor y <strong>3.000 € + IVA</strong> en la del comprador. Mismo servicio integral que la clásica, otro reparto.",
    honorarioBullet: "Honorarios repartidos 3.000 € + IVA cada parte",
    equipoCierre:
      "Sebastián y Daniel ejecutan el servicio; el comprador entiende desde el principio qué parte del honorario asume.",
    steps: [
      {
        visualFirst: false,
        title: "Elegimos el reparto y abrimos expediente",
        lead: "Antes de visitas comerciales, fijamos 3.000 € + IVA por parte y firmamos intermediación.",
        img: "imagenes/familia1.jpg",
        imgAlt: "Acuerdo de honorarios compartidos",
        cap: "Contrato transparente",
        how: [
          "Reunión y valoración del inmueble.",
          "Contrato con reparto 50 / 50 explícito.",
          "Mensaje claro en portal para compradores.",
          "Apertura de panel vendedor y seguimiento comprador.",
        ],
        checks: ["Reparto en contrato", "Sin % oculto", "Anuncio coherente"],
      },
      {
        visualFirst: true,
        title: "Marketing y cualificación",
        lead: "Misma calidad de difusión que la venta clásica: portales y cartera NH.",
        img: "imagenes/portales/idealista.jpg",
        imgAlt: "Publicación con honorarios compartidos",
        cap: "Portales + demanda NH",
        how: [
          "Reportaje y anuncio profesional.",
          "Idealista, pisos.com y cartera.",
          "Filtro de solvencia obligatorio.",
          "El comprador sabe el reparto antes de ofertar.",
        ],
        checks: ["Compradores informados", "Filtro financiero", "Difusión completa"],
      },
      {
        visualFirst: false,
        title: "Visitas y negociación con equipo NH",
        lead: "Agente en visitas cualificadas; negociación equilibrada porque ambas partes pagan parte del servicio.",
        img: "imagenes/inmobiliario5.jpg",
        imgAlt: "Visitas gestionadas Nueva Habitat",
        cap: "Visitas · negociación",
        how: [
          "Agenda coordinada con vendedor.",
          "Presentación profesional del inmueble.",
          "Ofertas con transparencia de honorarios.",
          "Daniel o Sebastián en el expediente.",
        ],
        checks: ["Agente NH", "Ofertas filtradas", "Trato a las dos partes"],
      },
      {
        visualFirst: true,
        title: "Arras y compromiso del comprador",
        lead: "El comprador que acepta el reparto firma arras con la misma claridad que el vendedor.",
        img: "imagenes/contrato1.jpg",
        imgAlt: "Arras con reparto de honorarios",
        cap: "Arras · FIRMACERT",
        how: [
          "Reserva y arras redactadas con claridad.",
          "Honorarios de cada parte en el cuadro resumen.",
          "Seguimiento hipoteca y plazos.",
          "Comunicación hasta escritura.",
        ],
        checks: ["Cláusulas legibles", "Comprador comprometido", "Plazos controlados"],
      },
      {
        visualFirst: false,
        title: "Escritura: cobro repartido",
        lead: "Cierre en notaría con cobro de 3.000 € + IVA a vendedor y 3.000 € + IVA a comprador según contrato.",
        img: "imagenes/danieljuan/foto2.png",
        imgAlt: "Cierre en notaría con equipo Nueva Habitat",
        cap: "Notaría · llaves",
        how: [
          "Documentación completa ambas partes.",
          "Coordinación notaría y banco.",
          "Equipo presente en el cierre habitual.",
          "Honorarios repartidos al cerrar.",
        ],
        checks: ["6.000 € + IVA total", "50 / 50 real", "Cierre con confianza"],
      },
    ],
  },
  clasica: {
    kicker: "Venta clásica · premium",
    headIntro:
      "Servicio clásico de intermediación: el vendedor asume los 6.000 € + IVA; el comprador no paga honorarios Nueva Habitat.",
    priceBannerStrong: "6.000 € + IVA",
    priceBannerText:
      "Honorarios <strong>totales en la parte vendedora</strong> · comprador <strong>0 €</strong> de honorarios NH. Mensaje claro: «sin honorarios de comprador».",
    badge: "Incluido · 6.000 € + IVA",
    capLabel: "Venta clásica · Nueva Habitat",
    pagoBox:
      "<strong>6.000 € + IVA</strong> de intermediación en la operación del <strong>vendedor</strong>. El comprador no paga honorarios de agencia. ¿Prefieres repartir? <a href=\"/reparto-honorarios-50-50-venta-barcelona\" style=\"color:var(--eh-accent-soft)\">Reparto 50/50</a>.",
    honorarioBullet: "Honorarios 6.000 € + IVA en vendedor (comprador 0 €)",
    equipoCierre:
      "Venta clásica: máxima dedicación de Sebastián y Daniel con honorarios concentrados en quien vende.",
    steps: [
      {
        visualFirst: false,
        title: "Contratas la venta clásica: estrategia y expediente",
        lead: "Valoración profunda, plan de venta y apertura del expediente premium.",
        img: "imagenes/inmobiliario4.jpg",
        imgAlt: "Oficina Nueva Habitat Les Corts",
        cap: "Estrategia · valoración",
        how: [
          "Contrato de intermediación clásica.",
          "Informe de mercado detallado.",
          "Plan de marketing y timing.",
          "Gestor senior en todo el ciclo.",
        ],
        checks: ["6.000 € + IVA cerrados", "Sin honorarios comprador", "Equipo fundador"],
      },
      {
        visualFirst: true,
        title: "Difusión nacional y cartera",
        lead: "Reportaje completo, portales y red de compradores cualificados.",
        img: "imagenes/pexels-fotografiagmazg-10050066.jpg",
        imgAlt: "Reportaje venta clásica",
        cap: "Marketing completo",
        how: [
          "Foto, vídeo y storytelling del anuncio.",
          "Idealista, pisos.com y cartera NH.",
          "Seguimiento de métricas y ajustes de precio.",
          "Presentación a compradores serios.",
        ],
        checks: ["Máxima exposición", "Cartera NH", "Estrategia activa"],
      },
      {
        visualFirst: false,
        title: "Visitas y negociación con agente NH",
        lead: "Daniel o Sebastián en las visitas, recogen feedback y negocian ofertas contigo.",
        img: "imagenes/interior2.jpg",
        imgAlt: "Visita con agente fundador",
        cap: "Agente en cada visita",
        how: [
          "Cualificación previa obligatoria.",
          "Agente presenta y defiende el precio.",
          "Informes tras cada visita.",
          "Negociación profesional hasta la oferta.",
        ],
        checks: ["Delegas visitas", "Negociación experta", "Panel en tiempo real"],
      },
      {
        visualFirst: true,
        title: "Reserva, arras y comprador acompañado",
        lead: "El comprador recibe guía sin pagar honorarios; el vendedor sabe el coste total desde el inicio.",
        img: "imagenes/danieljuan/equipo-clientes.jpg",
        imgAlt: "Clientes y equipo tras operación",
        cap: "Arras · confianza",
        how: [
          "Oferta ganadora y reserva.",
          "Arras con FIRMACERT.",
          "Acompañamiento hipoteca comprador.",
          "Transparencia total de plazos.",
        ],
        checks: ["Comprador guiado", "Vendedor protegido", "Arras seguras"],
      },
      {
        visualFirst: false,
        title: "Notaría y entrega de llaves",
        lead: "Casos de éxito en notaría: equipo presente y honorarios del vendedor al cierre.",
        img: "imagenes/danieljuan/equipo-notaria-llaves.jpg",
        imgAlt: "Entrega llaves notaría Barcelona",
        cap: "Cierre · llaves",
        how: [
          "Checklist notarial completo.",
          "Gestoría banco y registros.",
          "Equipo en protocolo cuando hace falta.",
          "Cobro 6.000 € + IVA según contrato.",
        ],
        checks: ["Hasta las llaves", "Sin % sobre precio", "Operación cerrada"],
      },
    ],
  },
};

function renderStep(step, i, plan) {
  const modClass = step.visualFirst ? "iv2500-step-module iv2500-step-module--visual-first" : "iv2500-step-module";
  const howLis = step.how.map((li) => `              <li>${li}</li>`).join("\n");
  const checkLis = step.checks.map((li) => `            <li>${li}</li>`).join("\n");
  return `      <article class="${modClass} fade-up" id="nh-paso-${i + 1}">
        <header class="iv2500-step-intro">
          <span class="iv2500-step-badge">Paso ${i + 1}</span>
          <h3>${step.title}</h3>
          <p class="iv2500-step-lead">${step.lead}</p>
        </header>
        <div class="iv2500-step-visual">
          <span class="iv2500-visual-badge">${plan.badge}</span>
          <img src="${step.img}" alt="${step.imgAlt}" width="960" height="720" loading="lazy" decoding="async"/>
          <p class="iv2500-visual-cap"><strong>${plan.capLabel}</strong><span>${step.cap}</span></p>
        </div>
        <div class="iv2500-step-detail">
          <div class="iv2500-how">
            <h4>Cómo lo hacemos</h4>
            <ol>
${howLis}
            </ol>
          </div>
          <ul class="iv2500-checks">
${checkLis}
          </ul>
        </div>
      </article>`;
}

function renderCincoPasos(planId) {
  const plan = PLANS[planId];
  const stepsHtml = plan.steps.map((s, i) => renderStep(s, i, plan)).join("\n");
  return `<!-- BEGIN nh-cinco-pasos:${planId} -->
<section class="eh-section eh-section--plan" id="como-funciona" style="background:var(--eh-paper)">
  <div class="container">
    <div class="eh-section-head fade-up">
      <p class="iv2500-kicker-section">${plan.kicker}</p>
      <h2>¿Cómo funciona el servicio?</h2>
      <p>${plan.headIntro}</p>
    </div>
    <div class="iv2500-price-banner fade-up">
      <div><strong>${plan.priceBannerStrong}</strong></div>
      <p>${plan.priceBannerText}</p>
    </div>
    <div class="iv2500-steps-stack">
${stepsHtml}
    </div>
    <p class="iv2500-pago-box fade-up">${plan.pagoBox}</p>
  </div>
</section>
<!-- END nh-cinco-pasos:${planId} -->`;
}

function renderEquipo(planId) {
  const plan = PLANS[planId];
  const bullet = plan.honorarioBullet;
  const cierre = plan.equipoCierre;
  return `<!-- BEGIN nh-equipo:${planId} -->
<section class="eh-section eh-section--equipo" id="equipo" style="background:var(--eh-paper)">
  <div class="container">
    <div class="eh-section-head fade-up">
      <h2>Las personas detrás de tu venta</h2>
      <p>Conoces a <strong>Sebastián</strong> y a <strong>Daniel</strong> — no un call center. Te acompañan en visitas, trámites y el día de notaría.</p>
    </div>
    <div class="eh-profiles">
      <article class="eh-profile eh-profile--portrait fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/juan.jpg" alt="Sebastián Cárdenas — socio fundador de Nueva Habitat" width="680" height="850" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Equipo fundador</span>
          <h2>Sebastián</h2>
          <p class="eh-profile__role">CEO y socio fundador · Nueva Habitat</p>
          <p>Primera reunión, visitas que encajan y mensaje honesto sobre precio y plazos. Cualifica compradores y coordina el calendario contigo.</p>
          <ul class="eh-profile__bullets">
            <li>Valoración y estrategia barrio a barrio</li>
            <li>Visitas filtradas y citas en tus horarios</li>
            <li>Trato justo vendedor y comprador</li>
          </ul>
        </div>
      </article>
      <article class="eh-profile eh-profile--portrait eh-profile--reverse fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/daniel.jpg" alt="Daniel — socio fundador Nueva Habitat" width="680" height="850" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Equipo fundador</span>
          <h2>Daniel</h2>
          <p class="eh-profile__role">CEO y socio fundador · Nueva Habitat</p>
          <p>Más de veinte años en el sector: arras, hipoteca, banco y nervios de última hora. Explica el trámite en lenguaje claro.</p>
          <ul class="eh-profile__bullets">
            <li>Cierre y documentación</li>
            <li>Coordinación con notaría y gestoría</li>
            <li>Mismo compromiso ético desde el primer día</li>
          </ul>
        </div>
      </article>
      <div class="eh-equipo-vocacion fade-up">
        <div class="eh-split eh-split--reverse">
          <div class="eh-split-media">
            <img src="imagenes/danieljuan/foto2.png" alt="Equipo Nueva Habitat con clienta en notaría" loading="lazy" width="800" height="600"/>
          </div>
          <div class="eh-split-copy">
            <p class="eh-equipo-kicker">Vocación</p>
            <h2>Esto, para nosotros, es vocación</h2>
            <p>Vender o comprar en Barcelona suele ser un momento vital. Te decimos qué toca ahora — certificados, oferta, hipoteca — sin marearte.</p>
            <p>Nos gusta el trabajo bien hecho: visitas que suman, precio defendible y un cierre en el que todos entienden el acuerdo.</p>
          </div>
        </div>
      </div>
      <article class="eh-profile eh-profile--landscape fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/equipo-reunion.jpg" alt="Reunión documentación previa a notaría" width="960" height="600" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Casos de éxito</span>
          <h2>Contigo en cada fase</h2>
          <p class="eh-profile__role">Reuniones con sentido</p>
          <p>En mesa vemos papeles, plazos y ofertas. Sales sabiendo el siguiente paso — no con más dudas que cuando entraste.</p>
        </div>
      </article>
      <article class="eh-profile eh-profile--landscape eh-profile--reverse fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/equipo-clientes.jpg" alt="Clientes y equipo tras cerrar en notaría" width="960" height="600" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Confianza</span>
          <h2>Personas, no comisiones</h2>
          <p class="eh-profile__role">Operaciones cerradas con trato humano</p>
          <p>La mayoría llegan por recomendación. Nos importa que la operación acabe bien y que te acuerdes del trato, no solo del precio del metro.</p>
        </div>
      </article>
      <article class="eh-profile eh-profile--landscape fade-up">
        <div class="eh-profile__media">
          <img src="imagenes/danieljuan/equipo-notaria-llaves.jpg" alt="Nueva Habitat en notaría — entrega de llaves" width="960" height="600" loading="lazy" decoding="async"/>
        </div>
        <div class="eh-profile__body">
          <span class="eh-profile__tag">Notaría</span>
          <h2>Hasta el día de las llaves</h2>
          <p class="eh-profile__role">Transparencia hasta el protocolo</p>
          <p>Precio <strong>fijo y cerrado</strong>, documentación ordenada y equipo que responde hasta que las llaves cambian de manos.</p>
          <ul class="eh-profile__bullets">
            <li>${bullet}</li>
            <li>Trato honesto a vendedor y comprador</li>
            <li>Coordinación banco, gestoría y notaría</li>
          </ul>
          <p>${cierre}</p>
        </div>
      </article>
    </div>
  </div>
</section>
<!-- END nh-equipo:${planId} -->`;
}

function renderModules(planId) {
  return `${renderCincoPasos(planId)}\n\n${renderEquipo(planId)}`;
}

function replaceBlock(html, startMarker, endMarker, replacement) {
  const re = new RegExp(
    `<!-- BEGIN ${startMarker}[^>]*>[\\s\\S]*?<!-- END ${endMarker}[^>]*>`,
    "m",
  );
  if (re.test(html)) {
    return html.replace(re, replacement);
  }
  return null;
}

function ensureCssLinks(html) {
  let out = html;
  if (!out.includes("nh-servicio-5pasos.css")) {
    out = out.replace(
      /<link rel="stylesheet" href="css\/styles\.css"\s*\/?>/,
      (m) =>
        `${m}\n  <link rel="stylesheet" href="css/nh-servicio-5pasos.css" />\n  <link rel="stylesheet" href="css/eh-equipo.css" />`,
    );
  }
  if (!out.includes('class="eh-page"') && out.includes("<body>")) {
    out = out.replace("<body>", '<body class="eh-page">');
  }
  return out;
}

const TARGETS = [
  { file: "venta-digital-barcelona.html", plan: "digital", marker: "<!-- NH_PLAN_MODULES -->" },
  { file: "venta-comercial-barcelona.html", plan: "comercial" },
  { file: "venta-integral-barcelona.html", plan: "integral", marker: "<!-- NH_PLAN_MODULES -->" },
  { file: "reparto-honorarios-50-50-venta-barcelona.html", plan: "reparto", marker: "<!-- NH_PLAN_MODULES -->" },
  { file: "venta-clasica-barcelona.html", plan: "clasica", marker: "<!-- NH_PLAN_MODULES -->" },
];

for (const { file, plan, marker } of TARGETS) {
  const fp = path.join(ROOT, file);
  let html = fs.readFileSync(fp, "utf8");
  const block = renderModules(plan);

  let next = replaceBlock(html, "nh-cinco-pasos", "nh-cinco-pasos", renderCincoPasos(plan));
  if (next) html = next;
  next = replaceBlock(html, "nh-equipo", "nh-equipo", renderEquipo(plan));
  if (next) html = next;

  if (html.includes(marker)) {
    html = html.replace(marker, block);
  } else if (!replaceBlock(html, "nh-cinco-pasos", "nh-cinco-pasos", renderCincoPasos(plan))) {
    // venta-comercial: strip old iv2500 blocks
    html = html.replace(
      /<!-- BEGIN iv2500-eh-shell -->[\s\S]*?<!-- END iv2500-eh-shell -->/m,
      "",
    );
    html = html.replace(
      /<!-- BEGIN iv2500-cinco-pasos -->[\s\S]*?<!-- END iv2500-cinco-pasos -->/m,
      "",
    );
    const insertRe = /(<section class="lc-section" style="background:var\(var\(--negro\)|background:var\(--negro\))/;
    const navMatch = html.match(
      /<section class="lc-section" style="background:var\(--negro\);padding:2\.5rem 0">[\s\S]*?<\/section>/,
    );
    if (navMatch) {
      const idx = html.indexOf(navMatch[0]) + navMatch[0].length;
      html = html.slice(0, idx) + "\n\n" + block + "\n" + html.slice(idx);
    } else if (marker) {
      console.warn(`${file}: no insertion point — add ${marker}`);
      continue;
    }
  }

  html = ensureCssLinks(html);
  fs.writeFileSync(fp, html);
  console.log("OK", file, plan);
}