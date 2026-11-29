export function expandHousingAddressTable(catalog) {
  const table = catalog.addressTable;
  if (!table) return catalog;
  const { roads, rows, sourceId, coordinateSourceUrl } = table;
  const source = catalog.sources.find(item => item.id === sourceId);
  const records = rows.map(([roadIndex, entrance, lon, lat]) => {
    const [region, road] = roads[roadIndex];
    const roadAddress = road + " " + entrance;
    const key = (region + " " + roadAddress).split(" ").join("-");
    return {
      id: "molit-detached-address-" + key,
      name: roadAddress + " 단독주택",
      address: "충청남도 서천군 " + region + " " + roadAddress,
      region,
      type: "building-stock",
      subtype: "standard-detached-house",
      availability: "stock",
      recordUnit: "road-address",
      propertyCategory: "단독주택",
      addressPrecision: "street-number",
      sourceId,
      sourceUrl: source.url,
      sourceDate: source.date,
      isAvailable: false,
      coordinate: [lon, lat],
      coordinatePrecision: "road-address-entrance",
      coordinateSourceUrl,
    };
  });
  return { ...catalog, records: [...catalog.records, ...records] };
}
