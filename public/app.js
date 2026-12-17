const health = await fetch('/api/health');
if (!health.ok) document.querySelector('#app').textContent = 'Não foi possível contactar o servidor.';
