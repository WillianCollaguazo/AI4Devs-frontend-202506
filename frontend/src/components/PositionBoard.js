import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';

const styles = {
  header: { display: 'flex', alignItems: 'center', gap: 12, margin: '24px 0' },
  backBtn: { cursor: 'pointer', fontSize: 24, lineHeight: 1 },
  board: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 24 },
  column: { background: '#eef1f5', borderRadius: 16, padding: 16, minHeight: 260, border: '1px solid #e5e7eb' },
  columnTitle: { fontWeight: 700, fontSize: 18, marginBottom: 12 },
  card: { background: '#ffffff', borderRadius: 12, padding: 14, marginBottom: 14, boxShadow: '0 2px 6px rgba(0,0,0,0.06)', cursor: 'grab' },
  name: { fontWeight: 600, marginBottom: 8 },
  dots: { display: 'flex', gap: 6 },
  dot: { width: 12, height: 12, borderRadius: '50%', background: '#22c55e' },
  dropOver: { outline: '2px dashed #3b82f6', background: '#e9f2ff' }
};

const PositionBoard = () => {
  const { id: positionId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [positionName, setPositionName] = useState('');
  const [steps, setSteps] = useState([]);
  const [columns, setColumns] = useState({});
  const [dragOverStepId, setDragOverStepId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const sortedSteps = useMemo(
    () => [...steps].sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0)),
    [steps]
  );

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [flowRes, candsRes] = await Promise.all([
          fetch(`http://localhost:3010/position/${positionId}/interviewflow`),
          fetch(`http://localhost:3010/position/${positionId}/candidates`)
        ]);
        if (!flowRes.ok) throw new Error('No se pudo obtener el flujo');
        if (!candsRes.ok) throw new Error('No se pudo obtener candidatos');

        const flow = await flowRes.json();
        const apps = await candsRes.json();

        const stepsArr = (flow?.interviewFlow?.interviewSteps || []);
        if (mounted) {
          setPositionName(flow?.positionName || '');
          setSteps(stepsArr);

          const byStepId = {};
          stepsArr.forEach(s => { byStepId[s.id] = []; });

          apps.forEach(a => {
            const step = stepsArr.find(s => s.name === a.currentInterviewStep);
            const targetId = step ? step.id : stepsArr[0]?.id;
            if (targetId) {
              byStepId[targetId] = byStepId[targetId] || [];
              byStepId[targetId].push({
                id: a.id,
                fullName: a.fullName,
                averageScore: a.averageScore || 0,
                applicationId: a.applicationId
              });
            }
          });

          setColumns(byStepId);
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [positionId]);

  const onDragStart = (e, payload) => {
    e.dataTransfer.setData('application/json', JSON.stringify(payload));
  };

  const onDragOver = (e, stepId) => {
    e.preventDefault();
    if (dragOverStepId !== stepId) setDragOverStepId(stepId);
  };

  const onDragLeave = (e, stepId) => {
    e.preventDefault();
    if (dragOverStepId === stepId) setDragOverStepId(null);
  };

  const moveCardOptimistic = ({ fromStepId, toStepId, candidateId }) => {
    setColumns(prev => {
      const copy = { ...prev };
      const from = (copy[fromStepId] || []).slice();
      const to = (copy[toStepId] || []).slice();
      const idx = from.findIndex(c => c.id === candidateId);
      if (idx !== -1) {
        const [card] = from.splice(idx, 1);
        to.unshift(card);
      }
      copy[fromStepId] = from;
      copy[toStepId] = to;
      return copy;
    });
  };

  const onDrop = async (e, toStepId) => {
    e.preventDefault();
    try {
      const data = JSON.parse(e.dataTransfer.getData('application/json'));
      const { fromStepId, candidateId, applicationId } = data;
      if (fromStepId === toStepId) return;

      moveCardOptimistic({ fromStepId, toStepId, candidateId });

      const res = await fetch(`http://localhost:3010/candidates/${candidateId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applicationId, currentInterviewStep: String(toStepId) })
      });
      if (!res.ok) {
        throw new Error('No se pudo actualizar la fase');
      }
      setErrorMsg('');
    } catch (err) {
      console.error(err);
      setErrorMsg('No se pudo actualizar la fase. Inténtalo de nuevo.');
      setLoading(true);
      setColumns({});
      setSteps([]);
      const [flowRes, candsRes] = await Promise.all([
        fetch(`http://localhost:3010/position/${positionId}/interviewflow`),
        fetch(`http://localhost:3010/position/${positionId}/candidates`)
      ]);
      const flow = await flowRes.json();
      const apps = await candsRes.json();
      const stepsArr = (flow?.interviewFlow?.interviewSteps || []);
      setPositionName(flow?.positionName || '');
      setSteps(stepsArr);
      const byStepId = {};
      stepsArr.forEach(s => { byStepId[s.id] = []; });
      apps.forEach(a => {
        const step = stepsArr.find(s => s.name === a.currentInterviewStep);
        const targetId = step ? step.id : stepsArr[0]?.id;
        if (targetId) {
          byStepId[targetId].push({ id: a.id, fullName: a.fullName, averageScore: a.averageScore || 0, applicationId: a.applicationId });
        }
      });
      setColumns(byStepId);
      setLoading(false);
    }
    setDragOverStepId(null);
  };

  if (loading) return <div className="container mt-4">Cargando...</div>;

  return (
    <div className="container">
      <div style={styles.header}>
        <span style={styles.backBtn} onClick={() => navigate('/positions')} aria-label="Volver" title="Volver">←</span>
        <h2 style={{ margin: 0 }}>{positionName || 'Position'}</h2>
      </div>
      {errorMsg && (
        <div className="alert alert-danger" role="alert">
          {errorMsg}
        </div>
      )}

      <div style={styles.board}>
        {sortedSteps.map(step => (
          <div
            key={step.id}
            style={{ ...styles.column, ...(dragOverStepId === step.id ? styles.dropOver : {}) }}
            onDragOver={(e) => onDragOver(e, step.id)}
            onDragLeave={(e) => onDragLeave(e, step.id)}
            onDrop={(e) => onDrop(e, step.id)}
          >
            <div style={styles.columnTitle}>{step.name}</div>
            {(columns[step.id] || []).map(card => (
              <div
                key={card.id}
                style={styles.card}
                draggable
                onDragStart={(e) => onDragStart(e, { fromStepId: step.id, candidateId: card.id, applicationId: card.applicationId })}
              >
                <div style={styles.name}>{card.fullName}</div>
                <div style={styles.dots}>
                  {Array.from({ length: Math.max(0, Math.round(card.averageScore || 0)) }).map((_, i) => (
                    <span key={i} style={styles.dot} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

export default PositionBoard;


