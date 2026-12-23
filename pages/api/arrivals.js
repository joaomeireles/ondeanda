export default async function handler(req, res) {
  const { stop_id } = req.query;
  if (!stop_id) return res.status(400).json({ error: 'stop_id required' });
  try {
    const response = await fetch(`https://api.carrismetropolitana.pt/v2/arrivals/by_stop/${stop_id}`);
    const data = await response.json();
    
    const arrivals = (data || []).slice(0, 10).map(a => {
      // Extract clean line number from [LA77N]1506 style IDs
      let line = a.line_id || '?';
      const match = line.match(/\](\d+)/);
      if (match) line = match[1];
      
      return {
        line,
        headsign: a.headsign || '',
        scheduled: a.scheduled_arrival || null,
        estimated: a.estimated_arrival || a.scheduled_arrival || null,
        estimated_unix: a.estimated_arrival_unix || a.scheduled_arrival_unix || null
      };
    }).filter(a => a.scheduled);

    res.status(200).json(arrivals);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch arrivals' });
  }
}