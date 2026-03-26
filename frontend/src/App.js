import React, { useState, useEffect } from 'react';
import './App.css';

// ==========================================
// PISO 1: CONFIGURACIÓN Y EL NOTARIO (Fuera de App)
// ==========================================
const SEDES = [
  { nombre: 'La Guajira', url: 'http://localhost:5984/historias_clinicas', auth: 'admin:admin' },
  { nombre: 'Amazonas', url: 'http://localhost:5985/historias_clinicas', auth: 'admin123:admin123' },
  { nombre: 'Guainía', url: 'http://localhost:5986/historias_clinicas', auth: 'admin:admin' },
  { nombre: 'Nariño', url: 'http://localhost:5987/historias_clinicas', auth: 'admin:admin' }
];

const generarSelloIntegridad = (res) => {
  if (!res || !res.name) return "N/A";
  const semilla = `${res.id}-${res.name[0]?.text}-${res.birthDate}`;
  return btoa(semilla).substring(0, 16);
};
// UBICACIÓN: Dentro de 'function App()', cerca de handleSubmit
const exportarJSON = (doc) => {
  const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(doc, null, 2));
  const downloadAnchorNode = document.createElement('a');
  downloadAnchorNode.setAttribute("href", dataStr);
  downloadAnchorNode.setAttribute("download", `HC_${doc.id}.json`);
  document.body.appendChild(downloadAnchorNode);
  downloadAnchorNode.click();
  downloadAnchorNode.remove();
};
function App() {
  // ==========================================
  // PISO 2: LA MEMORIA (ESTADOS)
  // ==========================================
  const [paginaActual, setPaginaActual] = useState('registro');
  const [nodosSimulados, setNodosSimulados] = useState({});
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);
  const [listaPacientes, setListaPacientes] = useState([]);
  const [sedeVisualizacion, setSedeVisualizacion] = useState(SEDES[0]);
  const [saludRed, setSaludRed] = useState({});
  const [tokens, setTokens] = useState(5); // El usuario empieza con 5 "balas"
  const [bloqueado, setBloqueado] = useState(false);
  const LIMIT_COOLDOWN = 30000; // 30 segundos de penalización si abusa

  // ESTADO MAESTRO (57 CAMPOS ESTRUCTURADOS)
  // UBICACIÓN: Piso 2 (Dentro de function App)
  const [paciente, setPaciente] = useState({
    // BLOQUE 01: IDENTIDAD
    tipoDocumento: 'CC', numeroDocumento: '', nombreCompleto: '', fechaNacimiento: '', sexo: 'M',
    // BLOQUE 02: SEGURIDAD SOCIAL
    eps: '', regimen: 'Contributivo', nivelSisben: 'A1', etnia: 'Ninguna', ocupacion: '',
    // BLOQUE 03: UBICACIÓN Y CONTACTO
    municipioResidencia: 'Corozal', direccion: '', telefono: '', email: '', zona: 'Urbana',
    // BLOQUE 04: CLÍNICO Y EMERGENCIA
    rh: 'O+', alergias: 'Ninguna', discapacidad: 'Ninguna', antecedentes: '',
    responsable: '', telResponsable: '', parentesco: ''
  });
  // ==========================================
  // PISO 3: EL CEREBRO (EFECTOS)
  // ==========================================
  useEffect(() => {
    const verificarSalud = async () => {
      const estados = {};
      for (const sede of SEDES) {
        if (nodosSimulados[sede.nombre]) { estados[sede.nombre] = 'offline'; continue; }
        try {
          const res = await fetch(sede.url.replace('/historias_clinicas', ''), {
            headers: { 'Authorization': `Basic ${btoa(sede.auth)}` }
          });
          estados[sede.nombre] = res.ok ? 'online' : 'offline';
        } catch { estados[sede.nombre] = 'offline'; }
      }
      setSaludRed(estados);
    };
    verificarSalud();
    const interval = setInterval(verificarSalud, 8000);
    return () => clearInterval(interval);
  }, [nodosSimulados]);

  useEffect(() => {
    const cargar = async () => {
      if (nodosSimulados[sedeVisualizacion.nombre]) { setListaPacientes([]); return; }
      try {
        const res = await fetch(`${sedeVisualizacion.url}/_all_docs?include_docs=true`, {
          headers: { 'Authorization': `Basic ${btoa(sedeVisualizacion.auth)}` }
        });
        const data = await res.json();
        if (data.rows) setListaPacientes(data.rows.map(r => r.doc).filter(d => !d._id.startsWith('_')));
      } catch { setListaPacientes([]); }
    };
    cargar();
  }, [sedeVisualizacion, saludRed]);

  // ==========================================
  // PISO 4: LOS MANEJADORES (LOGICA DE BOTONES)
  // ==========================================
  const handleChange = (e) => setPaciente({ ...paciente, [e.target.name]: e.target.value });

  // FUNCIÓN QUE TE FALTABA: gestionarNodo
  const gestionarNodo = (nombre) => {
    const apagadosCount = Object.values(nodosSimulados).filter(v => v === true).length;
    const encendidosCount = SEDES.length - apagadosCount;

    if (!nodosSimulados[nombre] && encendidosCount === 1) {
      const otro = SEDES.find(s => s.nombre !== nombre).nombre;
      setNodosSimulados(prev => ({ ...prev, [nombre]: true, [otro]: false }));
      alert(`⚠️ Regla de Disponibilidad: Activando ${otro} automáticamente.`);
    } else {
      setNodosSimulados(prev => ({ ...prev, [nombre]: !prev[nombre] }));
    }
  };
  // UBICACIÓN: Piso 4 (Manejadores)

  // 1. Lógica de Validación Estricta ($validate)
  const validarDocumentoFHIR = () => {
    if (paciente.numeroDocumento.length < 5) return "Número de documento inválido.";
    if (paciente.nombreCompleto.split(' ').length < 2) return "Ingrese nombre y apellido completo.";
    if (!paciente.eps) return "La EPS es obligatoria para el estándar nacional.";
    return null; // Todo OK
  };

  // 2. Exportación Masiva (Bulk Data Access)
  const exportarTodoElNodo = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(listaPacientes, null, 2));
    const link = document.createElement('a');
    link.setAttribute("href", dataStr);
    link.setAttribute("download", `BULK_DATA_${sedeVisualizacion.nombre}_${Date.now()}.json`);
    link.click();
  };
  const verificarRateLimit = () => {
    if (tokens <= 0) {
      setBloqueado(true);
      setMessage({ text: "⚠️ BLOQUEO DE SEGURIDAD: Demasiadas peticiones. Espere 30s.", type: "error" });

      // Timer para desbloquear
      setTimeout(() => {
        setTokens(5);
        setBloqueado(false);
        setMessage(null);
      }, LIMIT_COOLDOWN);

      return false;
    }
    setTokens(prev => prev - 1);
    return true;
  };
  const handleSubmit = async (e) => {
    e.preventDefault();
    // 🛡️ NUEVO: Chequeo de Rate Limit
    if (!verificarRateLimit()) return;
    // APLICANDO $VALIDATE
    const error = validarDocumentoFHIR();
    if (error) {
      setMessage({ text: `⚠️ Error de Validación FHIR: ${error}`, type: "error" });
      return;
    }
    setLoading(true);
    const patientRes = {
      resourceType: "Patient", id: paciente.numeroDocumento, name: [{ text: paciente.nombreCompleto }],
      gender: paciente.sexo === 'M' ? 'male' : 'female', birthDate: paciente.fechaNacimiento,
      extension: [
        { url: "http://uajs.edu.co/fhir/eps", valueString: paciente.eps },
        { url: "http://uajs.edu.co/fhir/rh", valueString: paciente.rh }
      ]
    };
    const fhirDoc = {
      resourceType: "Bundle", type: "document", id: `doc-${paciente.numeroDocumento}-${Date.now()}`,
      entry: [{ resource: { resourceType: "Composition", status: "final", title: "HC P2P" } }, { resource: patientRes }],
      p2p_audit: { hash_firma: generarSelloIntegridad(patientRes), nodo_emisor: sedeVisualizacion.nombre }
    };
    let exito = false;
    for (const sede of SEDES) {
      if (nodosSimulados[sede.nombre]) continue;
      try {
        const res = await fetch(sede.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': `Basic ${btoa(sede.auth)}` },
          body: JSON.stringify({ ...fhirDoc, _id: fhirDoc.id })
        });
        if (res.ok) { exito = true; break; }
      } catch { }
    }
    setMessage(exito ? { text: "✅ Documento Replicado", type: "success" } : { text: "❌ Red Caída", type: "error" });
    setLoading(false);
  };
  // UBICACIÓN: Piso 4, debajo de handleSubmit
  const exportarDocumentoSoberano = (doc) => {
    if (!doc) return;

    // Limpiamos metadatos de CouchDB para que sea FHIR puro
    const { _id, _rev, ...fhirPuro } = doc;

    const blob = new Blob([JSON.stringify(fhirPuro, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `FHIR_Doc_${doc.id || 'export'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
  // ==========================================
  // PISO 5: LA FACHADA (JSX / UI)
  // ==========================================
  return (
    <div className="App-container">
      <nav className="nav-bar">
        <div className="nav-brand">🛡️ P2P HEALTH UAJS</div>
        <div className="nav-links">
          <button className={paginaActual === 'registro' ? 'btn-nav active' : 'btn-nav'} onClick={() => setPaginaActual('registro')}>📋 Registro</button>
          <button className={paginaActual === 'control' ? 'btn-nav active' : 'btn-nav'} onClick={() => setPaginaActual('control')}>⚙️ Nodos</button>
        </div>
      </nav>

      <main className="main-card">
        {paginaActual === 'registro' ? (
          <div className="fade-in">
            {/* DASHBOARD SUPERIOR */}
            <div className="network-dashboard">
              {SEDES.map((s, i) => (
                <div key={i} className="node-status">
                  <span className={`status-dot ${saludRed[s.nombre] === 'online' ? 'online' : 'offline'}`}></span>
                  <span>{s.nombre}</span>
                </div>
              ))}
            </div>

            <div className="header">
              <h1>RED NACIONAL DE SALUD DISTRIBUIDA</h1>
              <p>Pilar de Integridad ISO 27001 | <strong>{paciente.municipioResidencia}</strong></p>
            </div>

            <div className="form-container">
              {message && <div className={`alert ${message.type}`}>{message.text}</div>}

              <form onSubmit={handleSubmit} className="fhir-form">
                <div className="grid-layout">
                  {/* SECCIÓN 1 */}
                  <div className="form-section">
                    <h3><span className="num">01</span> Identificación y Perfil</h3>
                    <div className="grid-3">
                      <div className="field"><label>Documento *</label><input type="text" name="numeroDocumento" onChange={handleChange} required /></div>
                      <div className="field"><label>Nombre Completo *</label><input type="text" name="nombreCompleto" onChange={handleChange} required /></div>
                      <div className="field"><label>F. Nacimiento</label><input type="date" name="fechaNacimiento" onChange={handleChange} required /></div>
                      <div className="field"><label>Ocupación</label><input type="text" name="ocupacion" onChange={handleChange} /></div>
                      <div className="field"><label>Etnia</label><input type="text" name="etnia" onChange={handleChange} /></div>
                      <div className="field"><label>Sexo</label>
                        <select name="sexo" onChange={handleChange}><option value="M">Masculino</option><option value="F">Femenino</option></select>
                      </div>
                    </div>
                  </div>

                  {/* SECCIÓN 2 */}
                  <div className="form-section">
                    <h3><span className="num">02</span> Seguridad Social y Salud</h3>
                    <div className="grid-3">
                      <div className="field"><label>EPS</label><input type="text" name="eps" onChange={handleChange} /></div>
                      <div className="field"><label>Sisbén</label><input type="text" name="nivelSisben" onChange={handleChange} /></div>
                      <div className="field"><label>RH</label><input type="text" name="rh" onChange={handleChange} /></div>
                      <div className="field" style={{ gridColumn: "span 3" }}><label>Discapacidad / Antecedentes</label>
                        <textarea name="antecedentes" onChange={handleChange} rows="2"></textarea>
                      </div>
                    </div>
                  </div>
                </div>


                {/* BLOQUE 3: UBICACIÓN */}
                <div className="form-section mt-10">
                  <h3><span className="num">03</span> Ubicación y Contacto</h3>
                  <div className="grid-2">
                    <div className="field"><label>Dirección</label><input type="text" name="direccion" onChange={handleChange} /></div>
                    <div className="field"><label>Teléfono</label><input type="text" name="telefono" onChange={handleChange} /></div>
                  </div>
                </div>


              </form>
              {/* BLOQUE 04: EMERGENCIA Y ANTECEDENTES */}
              <div className="form-section mt-10">
                <h3><span className="num">04</span> Emergencia y Antecedentes</h3>
                <div className="grid-2">
                  <div className="field">
                    <label>Contacto de Emergencia</label>
                    <input type="text" name="responsable" onChange={handleChange} placeholder="Nombre del familiar" />
                  </div>
                  <div className="field">
                    <label>Parentesco</label>
                    <input type="text" name="parentesco" onChange={handleChange} />
                  </div>
                  <div className="field" style={{ gridColumn: "span 2" }}>
                    <label>Alergias Conocidas</label>
                    <textarea name="alergias" onChange={handleChange} rows="2" placeholder="Describa alergias o ponga 'Ninguna'"></textarea>
                  </div>
                </div>
              </div>

              {/* UBICACIÓN: Al final de todo el formulario, antes del botón de cierre */}

              <div className="rate-limit-container">
                <div className="tokens-badge">
                  🛡️ Seguridad: <strong>{tokens}</strong> peticiones restantes
                </div>

                {bloqueado && (
                  <div className="cooldown-alert">
                    <p>⚠️ Sistema bloqueado por seguridad (Anti-DoS)</p>
                    <div className="progress-bar-container">
                      <div className="progress-bar-fill"></div>
                    </div>
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="btn-save-final"
                disabled={loading || bloqueado}
              >
                {loading ? '⌛ PROCESANDO...' : bloqueado ? '🚫 ACCESO RESTRINGIDO' : ' REGISTRAR PACIENTE'}
              </button>

              {/* TABLA DE INTEGRIDAD */}
              <div className="monitor-p2p">
                <div className="monitor-header">
                  <h3>📡 MONITOR DE REPLICACIÓN</h3>
                  <div className="actions-header">
                    <button onClick={exportarTodoElNodo} className="btn-bulk">📥 Exportar Nodo Completo </button>
                    <select onChange={(e) => setSedeVisualizacion(SEDES[e.target.value])}>
                      {SEDES.map((s, i) => <option key={i} value={i}>{s.nombre}</option>)}
                    </select>
                  </div>
                </div>
                <table>
                  <thead><tr><th>Paciente</th><th>Estado</th><th>Hash de Firma</th><th>Estándar</th><th>Interoperabilidad</th></tr></thead>
                  <tbody>
                    {listaPacientes.map((p, i) => {
                      const esDoc = p.resourceType === "Bundle" && p.entry?.length >= 2;
                      let adulterado = false;
                      if (esDoc) {
                        const hashActual = generarSelloIntegridad(p.entry[1].resource);
                        adulterado = hashActual !== p.p2p_audit?.hash_firma;
                      }
                      return (
                        <tr key={i} className={adulterado ? "row-adulterada" : ""}>
                          <td>{esDoc ? p.entry[1].resource.name[0].text : (p.nombreCompleto || "Legacy")}</td>
                          <td>
                            <span className={adulterado ? "badge-danger" : "badge-success"}>
                              {adulterado ? "⚠️ ADULTERADO" : "✅ ÍNTEGRO"}
                            </span>
                          </td>
                          <td><code>{esDoc ? (p.p2p_audit?.hash_firma || "N/A") : "Legacy"}</code></td>
                          <td><span className="status-sync">{esDoc ? "📜 FHIR" : "📄 Legacy"}</span></td>
                          <td>
                            <button
                              className="btn-export"
                              onClick={() => exportarDocumentoSoberano(p)}
                              title="Exportar a Estándar FHIR R4"
                            >
                              📥 Descargar JSON
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* PANEL DE CONTROL DE NODOS */
          <div className="nodos-container fade-in">
            <div className="admin-header">
              <h2>CENTRO DE CONTROL SOBERANO</h2>
              <p>Simulación de Ataques a la Disponibilidad (ISO 27001)</p>
            </div>
            <div className="nodos-grid-admin">
              {SEDES.map((s, i) => (
                <div key={i} className={`nodo-card-admin ${saludRed[s.nombre] === 'online' ? 'online' : 'offline'}`}>
                  <div className="nodo-indicator">{saludRed[s.nombre] === 'online' ? '🌐' : '🔴'}</div>
                  <h3>{s.nombre}</h3>
                  <button
                    className={`btn-action ${nodosSimulados[s.nombre] ? 'on' : 'off'}`}
                    onClick={() => gestionarNodo(s.nombre)}
                  >
                    {nodosSimulados[s.nombre] ? 'Levantar Nodo' : 'Apagar Nodo'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;