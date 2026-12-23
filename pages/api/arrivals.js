export default async function handler(req, res) {
  const { stop_id } = req.query;
  if (!stop_id) return res.status(400).json({ error: 'stop_id required' });
  try {
    const response = await fetch(`https://api.carrismetropolitana.pt/v2/arrivals/by_stop/${stop_id}`);
    const data = await response.json();
    // Return simplified arrivals (next few)
    const arrivals = (data || []).slice(0, 8).map(a => ({
      line: a.line_id || a.route_short_name || '?',
      estimated: a.estimated_arrival || a.scheduled_arrival,
      scheduled: a.scheduled_arrival,
      delay: a.delay,
      trip_id: a.trip_id
    }));
    res.status(200).json(arrivals);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch arrivals' });
  }
}