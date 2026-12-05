"""Free conversation shares the engine queue and cancellation lifecycle."""
import tempfile, threading, time, uuid
from pathlib import Path
from flask import request, jsonify
from runtime import ROOT,TEMP
from image_wire import decode_job
from free_assistant import validate_request, plan

def register(app,jobs,lock,pool,project_store=None):
 @app.post('/assistant/generation-recovery/ack')
 def acknowledge_generation_recovery():
  from generation_recovery import acknowledge
  try:
   value=request.get_json(silent=True)
   if not isinstance(value,dict):raise ValueError('恢复确认参数无效')
   if not project_store:return jsonify(deleted=False,retained=True)
   # A disk acknowledgement only retires the checkpoint. Polling still needs
   # the terminal job result if the save and the final status read cross.
   return jsonify(acknowledge(project_store(),value.get('projectId'),value.get('recoveryId'),value.get('recoveryVersion')))
  except Exception:return jsonify(deleted=False,retained=True)

 @app.route('/image-provider',methods=['GET','POST'])
 def image_provider():
  from image_provider import status,save
  try:
   if request.method=='GET':return jsonify(status())
   def commit(write):
    with lock:
     if any(j['status'] in ('queued','running') for j in jobs.values()):raise ValueError('请等待当前任务结束后修改图片模型')
     write()
   with lock:
    if any(j['status'] in ('queued','running') for j in jobs.values()):return jsonify(error='请等待当前任务结束后修改图片模型'),409
   return jsonify(save(request.get_json(silent=True),commit=commit))
  except ValueError as error:return jsonify(error=str(error)),400
  except Exception:return jsonify(error='图片连接未完成，请检查本人亿创配置和模型权限'),400

 @app.post('/image-provider/catalog')
 def image_catalog():
  from image_provider import refresh
  try:return jsonify(refresh(request.get_json(silent=True)))
  except ValueError as error:return jsonify(error=str(error)),400
  except Exception:return jsonify(error='亿创模型目录暂不可读取，请检查网络与本人 Key'),503

 @app.get('/assistant/models')
 def assistant_models():
  from assistant_models import status,_TygptError
  try:return jsonify(status(request.args.get('provider','codex')))
  except _TygptError as error:return jsonify(error=str(error)),503
  except Exception:return jsonify(error='模型连接不可用，请检查本人Codex账号或TYGPT PAT'),503

 @app.post('/assistant/key')
 def assistant_key():
  from assistant_models import save_key,_TygptError
  try:
   body=request.get_json(silent=True)
   if not isinstance(body,dict) or set(body)!={'key'}:raise ValueError('连接参数无效')
   def commit(write):
    with lock:
     if any(j['status'] in ('queued','running') for j in jobs.values()):raise ValueError('请等待当前任务结束后修改 TYGPT 连接')
     write()
   with lock:
    if any(j['status'] in ('queued','running') for j in jobs.values()):return jsonify(error='请等待当前任务结束后修改 TYGPT 连接'),409
   return jsonify(save_key(body['key'],commit=commit))
  except _TygptError as error:return jsonify(error=str(error)),400
  except Exception:return jsonify(error='TYGPT连接未保存，请核对本人PAT、网络及模型权限'),400

 def work(ident,body,split=False):
  item=jobs[ident]
  try:
   if item['cancel'].is_set():raise InterruptedError()
   item.update(status='running',message='正在生成图层…' if split else '正在更新已有方案…' if body.get('revisePlan') else '正在理解画面与要求…')
   def status(message):
    with lock:item['message']=str(message)[:300]
   recovery=None
   if split and project_store:
    from generation_recovery import GenerationRecovery
    recovery=GenerationRecovery(project_store(),body['title'],body.get('projectId'),ident)
   with tempfile.TemporaryDirectory(prefix='shijie-assistant-',dir=TEMP) as folder:
    if split:
     from assistant_split import generate
     def progress(value,message):
      with lock:item.update(progress=value,message=message)
     def checkpoint(scene,final=False):
      try:
       if recovery:recovery.save(scene)
      except Exception as error:
       # Each snapshot includes all finished layers. Later completions can
       # persist them together without making another image request.
       if final:raise ValueError('生成结果仍在本机任务中，磁盘保存失败；请回到原工程接收已有图层') from error
       status('图层已收到，恢复副本暂未写入；本批继续')
      finally:
       with lock:item.update(partial=scene,partialRevision=item.get('partialRevision',0)+1)
     result=generate(body,Path(folder),item['cancel'].is_set,progress,on_scene=checkpoint,download_dir=ROOT.parent/'交付包')
     if recovery:checkpoint(result,final=True)
    else:
     def reply(text):
      with lock:
       if not item['cancel'].is_set():item['previewText']=text
     result=plan(body,Path(folder),item['cancel'].is_set,status,reply)
   with lock:
    if item['cancel'].is_set():raise InterruptedError()
    item.update(status='completed',result=result,progress=1,message='助手已回复')
    item.pop('partial',None)
  except InterruptedError:item.update(status='cancelled',message='已停止对话，工程未修改')
  except Exception as error:
   # Do not emit HTTP request exceptions or credentials in responses/logs.
   from assistant_split import SceneDeliveryError
   message=str(error)[:240] if isinstance(error,(ValueError,SceneDeliveryError)) else '模型连接或回复未完成（'+type(error).__name__+'），已有结果保留；未自动重发生成'
   item.update(status='failed',message=message)
  finally:item['finished']=time.time()

 @app.post('/assistant/split')
 @app.post('/assistant/jobs')
 def assistant_job():
  split=request.path=='/assistant/split'
  from background_extent import ExtentError
  try:
   from assistant_split import validate as validate_split
   raw=decode_job(request.get_json(silent=True))
   if split:validate_split(raw);body=raw
   else:body=validate_request(raw)
  except ExtentError as error:return jsonify(error=str(error)),400
  except (ValueError,TypeError,RecursionError,KeyError):return jsonify(error='对话、图片或工程上下文无效，请检查后重试'),400
  project=body.get('projectId') if split else None
  scope=None
  if project:
   from generation_stages import split_scope
   scope=split_scope(body)
  with lock:
   if project:
    for ident,item in jobs.items():
     if item['status'] not in ('queued','running') or item.get('splitProject')!=project:continue
     if item.get('splitScope')==scope and not item['cancel'].is_set():return jsonify(id=ident,reused=True),202
     return jsonify(error='这个工程还有一批在处理，请等原批次结束后再生成其他范围。',code='PROJECT_SPLIT_ACTIVE'),409
   for key in list(jobs):
    if jobs[key].get('finished',float('inf'))<time.time()-3600:jobs.pop(key,None)
   if sum(j['status'] in ('queued','running') for j in jobs.values())>=app.config['JOB_WORKERS']+app.config['JOB_WAITING_LIMIT']:return jsonify(error=f"任务队列已满（{app.config['JOB_WORKERS']}个执行、最多{app.config['JOB_WAITING_LIMIT']}个等待），请稍后提交"),409
   ident=uuid.uuid4().hex;jobs[ident]={'mode':'assistant','status':'queued','progress':0,'message':'准备对话…','cancel':threading.Event()}
   if project:jobs[ident].update(splitProject=project,splitScope=scope)
  try:pool.submit(work,ident,body,split)
  except Exception:
   with lock:jobs.pop(ident,None)
   return jsonify(error='对话未能启动，工程未修改'),503
  return jsonify(id=ident),202
