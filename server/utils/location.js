function valid({ lat, lng } = {}) {
  return (
    Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180
  );
}
function nearby(rider, pickup) {
  const a = rider.coordinates,
    b = pickup.coordinates;
  if (!valid(b)) return true;
  if (!valid(a)) return false;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lng - b.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(h, 1))) <= Number(process.env.PICKUP_RADIUS_KM || 15);
}
module.exports = { nearby, valid };
