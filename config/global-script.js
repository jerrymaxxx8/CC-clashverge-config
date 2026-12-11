// Define main function (script entry)


function main(config, profileName) {
  if (config.dns) {
    const filter = Array.isArray(config.dns["fake-ip-filter"])
      ? config.dns["fake-ip-filter"]
      : [];
    for (const domain of ["+.nwpu.edu.cn", "vpn.nwpu.edu.cn"]) {
      if (!filter.includes(domain)) filter.push(domain);
    }
    config.dns["fake-ip-filter"] = filter;
  }
  return config;
}