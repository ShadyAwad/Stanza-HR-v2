"""Private bounded-memory stdin summary. Python standard library only.
Usage: python3 scripts/traffic-summary.py --host < /var/log/nginx/stanza/traffic.log
Never emits source addresses, request queries or credentials. Not a live server.
"""
import collections, datetime, json, math, os, shutil, sys, time
def host_metrics():
 if not sys.platform.startswith('linux'):return {'available':False,'reason':'Linux procfs unavailable'}
 try:
  def cpu():
   with open('/proc/stat') as stream:values=list(map(int,stream.readline().split()[1:9]))
   return sum(values),values[3]+values[4]
  interface=None
  with open('/proc/net/route') as stream:
   for line in stream:
    fields=line.split()
    if len(fields)>3 and fields[1]=='00000000' and int(fields[3],16)&1:interface=fields[0];break
  def network():
   if interface is None:return None
   with open('/proc/net/dev') as stream:
    for line in stream:
     if ':' in line and line.split(':',1)[0].strip()==interface:
      fields=line.split(':',1)[1].split();return int(fields[0]),int(fields[8])
   return None
  started=time.monotonic();first_cpu=cpu();first_network=network();time.sleep(.25);last_cpu=cpu();last_network=network();duration=time.monotonic()-started;total=last_cpu[0]-first_cpu[0];idle=last_cpu[1]-first_cpu[1]
  with open('/proc/meminfo') as stream:memory={line.split(':')[0]:int(line.split()[1])*1024 for line in stream if line.startswith(('MemTotal:','MemAvailable:'))}
  disk=shutil.disk_usage('/');vfs=os.statvfs('/')
  net={'available':first_network is not None and last_network is not None,'interface':interface}
  if net['available']:net.update({'receivedBytesSinceBoot':last_network[0],'sentBytesSinceBoot':last_network[1],'receivedBytesPerSecond':round(max(0,last_network[0]-first_network[0])/duration),'sentBytesPerSecond':round(max(0,last_network[1]-first_network[1])/duration)})
  return {'available':True,'sampleSeconds':round(duration,3),'logicalCPUs':os.cpu_count(),'aggregateCPUPercent':round(100*(total-idle)/total,2) if total>0 else None,'loadAverage':os.getloadavg(),'memoryBytes':memory,'rootFilesystemBytes':{'total':disk.total,'used':disk.used,'free':disk.free},'freeInodesPercent':round(vfs.f_favail/vfs.f_files*100,2) if vfs.f_files else None,'network':net,'note':'Short diagnostic snapshot, not a capacity benchmark. Default-interface counters are not billing/quota measurements.'}
 except (OSError,ValueError,IndexError):return {'available':False,'reason':'Host metrics unavailable'}
counts=collections.Counter();minutes={};sources=set();hist=[0]*2001
total=invalid=0;source_overflow=minute_overflow=False;first=last=None
for line in sys.stdin:
 try:
  r=json.loads(line);status=int(r['status']);seconds=float(r['seconds']);stamp=str(r['time']);datetime.datetime.fromisoformat(stamp)
  if not 100<=status<=599 or not math.isfinite(seconds) or seconds<0:raise ValueError()
 except (ValueError,KeyError,TypeError):invalid+=1;continue
 total+=1;counts[str(status)]+=1;minute=stamp[:16]
 if minute in minutes or len(minutes)<25000:minutes[minute]=minutes.get(minute,0)+1
 else:minute_overflow=True
 source=str(r.get('source',''))
 if source in sources or len(sources)<10000:sources.add(source)
 else:source_overflow=True
 hist[min(2000,int(seconds*100))]+=1;first=min(first or stamp,stamp);last=max(last or stamp,stamp)
 if r.get('class')=='login' and r.get('method')=='POST':counts['password_login_'+str(status)]+=1
 if r.get('scanner')==1:counts['scanner_path_matches']+=1
 if str(r.get('limit','')).startswith('REJECTED'):counts['proxy_rejected_or_dry_run']+=1
def percentile(p):
 if not total:return None
 count=0
 for i,n in enumerate(hist):
  count+=n
  if count>=math.ceil(total*p):return {'upperBoundSeconds':round((i+1)/100,2) if i<2000 else None,'atLeast20Seconds':i==2000}
print(json.dumps({'requests':total,'invalidLines':invalid,'first':first,'last':last,'approximateNetworkSources':len(sources),'networkSourcesCapped':source_overflow,'peakRequestsPerMinute':max(minutes.values(),default=0),'minuteBucketsCapped':minute_overflow,'responses':counts,'p50':percentile(.5),'p95':percentile(.95),'memoryBounds':{'sourceEntries':10000,'minuteEntries':25000,'latencyBuckets':2001},'host':host_metrics() if '--host' in sys.argv else None,'limitations':'Sources are not people; capped counts are lower bounds. Latency percentiles use 10ms buckets. Unlogged traffic cannot be reconstructed.'},indent=2))
