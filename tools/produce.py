#!/usr/bin/env python3
"""
Arcana of Terra / 泰拉秘仪 production CLI (Python 3.10+, stdlib only).

NO NETWORK CALLS unless --execute is explicitly supplied.

Usage:
  python tools/produce.py --ids MA02,MA13,CU07                     # only export prompts
  python tools/produce.py --all                                     # only export 78 prompts
  python tools/produce.py --ids MA02,MA13 --stage draft --execute   # paid API requests
  python tools/produce.py --ids MA02 --stage final --execute        # requires references/characters/MA02.png

Place licensed/authorized input art in references/characters/<CARD_ID>.png.
Optionally place a *character-free* style sheet in references/style/<arcana>.png.
Reference files are never redistributed by this project; users must check rights.
"""
from __future__ import annotations
import argparse, base64, concurrent.futures, csv, hashlib, json, mimetypes, os, sys, time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

BASE=Path(__file__).resolve().parents[1]
CARDS=json.loads((BASE/'catalog/cards.json').read_text(encoding='utf-8'))
BYID={c['id']:c for c in CARDS}
SUITS={'wands':'fire / russet red and brass', 'cups':'water / muted cobalt and pearl',
       'swords':'air / cold silver and storm blue', 'pentacles':'earth / aged gold and moss green',
       'major':'the palette in the individual specification'}
GLOBAL_STYLE='''Create an ORIGINAL high-quality vertical tarot illustration set in the fictional world of Terra.
Art direction: fine copperplate etching lines + restrained mineral watercolor + highly legible modern Japanese fantasy character anatomy. Weathered paper pigments and sophisticated cinematic staging. Not photorealistic, not 3D, not a generic anime splash illustration.
The art is a meaningful illustration with foreground, middle ground, and background; the environments and objects narrate the symbolic meaning. Different cards should have varied camera placements. No decorative clutter, no random magical crystals, no unnecessary bloom.

REFERENCE CONTROL:
When the first source image is supplied, it is the CHARACTER IDENTITY reference. Preserve recognizable face, ears/horns/tail, hairstyle and palette, clothing silhouette, and signature equipment. The source illustration is ONLY an identity reference: DO NOT copy its pose, background, exact illustration layout, or existing special effects.
When the second source image is supplied, it is a CHARACTER-FREE printing/material reference; inherit only texture and finishing, never add any subject from it.
A classic Rider–Waite–Smith tarot structure is encoded in the design specification, but this must be a new composition built from Terra's places, technology, and human drama, NOT an existing tarot picture with a swapped face.

OUTPUT:
Single finished scene. Leave an uncluttered 5% inner safety margin on the left/right, 7% on the top, and 13% at the bottom for later programmatic card text and framing. No written text, numbers, labels, logos, UI, watermarks, borders, or typography inside the generated image. No multiple card panels. Full-body characters when the composition calls for them; anatomically correct hands and accessories.'''

def count_requirement(card):
    cid=card['id']
    if card['arcana']=='major': return 'Follow any explicit count in the individual scene specification.'
    code=cid[2:]
    if code.isdigit():
        amount=int(code)
        obj={'wands':'wand/flag/pole-like objects','cups':'distinct vessels/cups','swords':'distinct sword-shaped objects','pentacles':'distinct coin/pentacle objects'}[card['arcana']]
        return f'IMPORTANT TAROT COUNT: exactly {amount} clearly countable {obj} represent the suit in the scene; no additional ambiguous duplicates. All {amount} must be visible, separated, and individually countable at thumbnail size.'
    return 'Court card: display ONE unmistakable suit emblem, but do not artificially add numbered suit objects.'

def make_prompt(card):
    return ('\n\n'.join([GLOBAL_STYLE,
        f"CARD {card['id']}: {card['title_en']} / {card['title']}. Featured operator: {card['operator']}. Tarot system Rider–Waite–Smith.",
        f"CHARACTER MUST-KEEP FEATURES (in Chinese): {card['identity']}",
        f"RWS VISUAL / SYMBOLIC ANCHORS: {card['rws_anchor']}",
        f"FRESH TERRA REINTERPRETATION AND STORY: {card['terra_reinterpretation']}",
        f"CAMERA / SPATIAL CONSTRAINTS / LIGHTING: {card['composition']}",
        f"SUIT PALETTE DIRECTION: {SUITS[card['arcana']]}",
        count_requirement(card),
        'NEVER do a head swap into the classical tarot image. Every meaningful physical object must have a believable reason to be present, and the art must remain readable in a small phone screen. Allegorical invented scenes are allowed; do not suggest these events are canon.']))

def data_url(path:Path):
    mime=mimetypes.guess_type(path.name)[0] or 'image/png'
    return f'data:{mime};base64,{base64.b64encode(path.read_bytes()).decode("ascii")}'

def call_api(url, payload, token, retries=2):
    raw=json.dumps(payload,ensure_ascii=False).encode('utf-8')
    for attempt in range(retries+1):
        req=Request(url, raw, headers={'Authorization':'Bearer '+token,
                                      'Content-Type':'application/json'}, method='POST')
        try:
            with urlopen(req,timeout=180) as resp:
                return json.loads(resp.read())
        except HTTPError as e:
            body=e.read().decode('utf-8',errors='replace')[:1600]
            if e.code in (429,500,502,503,504) and attempt < retries and 'credit_balance_exhausted' not in body:
                print(f'  HTTP {e.code}, retry attempt {attempt+1} (beware timeout/duplicate charges)', file=sys.stderr)
                time.sleep(2**attempt*3)
                continue
            raise RuntimeError(f'HTTP {e.code}: {body}') from e
        except (URLError,TimeoutError) as e:
            # Do not automatically retry ambiguous network failures; an image may already have been charged.
            raise RuntimeError(f'Network error, status uncertain: {e}') from e

def bill_estimate(usage):
    """Standard unit-price approximation ONLY: check official billing for actual charge."""
    if not usage:return None
    inp=usage.get('input_tokens_details') or {}
    out=usage.get('output_tokens_details') or {}
    text_in=inp.get('text_tokens',0)
    image_in=inp.get('image_tokens',0)
    image_out=out.get('image_tokens',usage.get('output_tokens',0))
    return round((text_in*5 + image_in*8 + image_out*30)/1_000_000,5)

def save_one(card,args):
    prompt=make_prompt(card)
    key=hashlib.sha256(prompt.encode('utf8')).hexdigest()
    output=BASE/'output'/args.stage/args.model/(card['id']+'_'+args.variant+'.png')
    meta=output.with_suffix('.json')
    if output.exists() and not args.force:
        return card['id'], 'exists', None
    if args.stage=='final':
        ref=BASE/'references'/'characters'/(card['id']+'.png')
        if not ref.exists() and not args.allow_no_ref:
            return card['id'], 'missing approved character reference (final refused)', None
    else:
        ref=BASE/'references'/'characters'/(card['id']+'.png')
    refs=[]
    if ref.exists():refs.append({'image_url':data_url(ref)})
    sty=BASE/'references'/'style'/(card['arcana']+'.png')
    if sty.exists():refs.append({'image_url':data_url(sty)})
    if args.stage=='final' and not refs and not args.allow_no_ref:
        return card['id'],'missing references',None
    payload=dict(model=args.model,prompt=prompt,n=1,
                 size=args.size or ('768x1328' if args.stage=='draft' else '1152x1984'),
                 quality=args.quality or ('medium' if args.stage=='draft' else 'xhigh'),
                 complexity=args.complexity or ('medium' if args.stage=='draft' else 'high'),
                 output_format='png')
    # GPT Image JSON edits use 'images' with data-URL elements; the image identity is the FIRST.
    if refs:
        payload['images']=refs
        url='https://api.openai.com/v1/images/edits'
    else:
        url='https://api.openai.com/v1/images/generations'
    try:
        result=call_api(url,payload,os.environ['OPENAI_API_KEY'])
        raw=result.get('data',[])[0].get('b64_json')
        if not raw:raise RuntimeError('No base64 image returned')
        output.parent.mkdir(parents=True,exist_ok=True)
        output.write_bytes(base64.b64decode(raw))
        usage=result.get('usage')
        record=dict(card_id=card['id'],operator=card['operator'],model=args.model,
                    stage=args.stage,variant=args.variant,endpoint=url,has_reference=bool(refs),
                    size=payload['size'],quality=payload['quality'],complexity=payload['complexity'],
                    prompt_sha256=key,usage=usage,
                    standard_usd_estimate=bill_estimate(usage),note='Estimate only, not actual billed charge')
        meta.write_text(json.dumps(record,ensure_ascii=False,indent=2),encoding='utf8')
        return card['id'],'ok',record['standard_usd_estimate']
    except Exception as e:
        return card['id'],f'FAILED: {e}',None

def main():
    parser=argparse.ArgumentParser(description='Art prompt builder and explicit opt-in API production')
    parser.add_argument('--ids',help='Comma-separated card IDs, e.g. MA02,WA06,CU07')
    parser.add_argument('--all',action='store_true',help='Select all 78 cards')
    parser.add_argument('--stage',choices=['draft','final'],default='draft')
    parser.add_argument('--model',default='gpt-image-2.6-flare')
    parser.add_argument('--size')
    parser.add_argument('--quality',choices=['low','medium','high','xhigh','max'])
    parser.add_argument('--complexity',choices=['low','medium','high'])
    parser.add_argument('--variant',default='v1')
    parser.add_argument('--jobs',type=int,default=2,help='Concurrent requests, start with 1-2 to respect rate limits')
    parser.add_argument('--limit',type=int,default=78,help='Hard limit on candidate cards for this run')
    parser.add_argument('--execute',action='store_true',help='EXPLICIT OPT-IN: requests paid API image generation')
    parser.add_argument('--allow-no-ref',action='store_true',help='Danger: permit final calls without character reference')
    parser.add_argument('--force',action='store_true')
    args=parser.parse_args()
    if not args.all and not args.ids:parser.error('Choose --ids ... or --all')
    selected=CARDS if args.all else [BYID[x.strip()] for x in args.ids.split(',') if x.strip()]
    selected=selected[:max(0,args.limit)]
    promptdir=BASE/'prompts';promptdir.mkdir(exist_ok=True)
    rows=[]
    for card in selected:
        p=make_prompt(card)
        (promptdir/(card['id']+'.txt')).write_text(p,encoding='utf8')
        rows.append({'id':card['id'],'operator':card['operator'],'title':card['title'],
                     'prompt':str(Path('prompts')/(card['id']+'.txt'))})
    with (BASE/'catalog/prompt_index.csv').open('w',newline='',encoding='utf-8-sig') as f:
        w=csv.DictWriter(f,fieldnames=['id','operator','title','prompt']);w.writeheader();w.writerows(rows)
    print(f'Prepared {len(selected)} prompts. API calls: {"ENABLED" if args.execute else "NONE"}')
    if not args.execute:
        print('Inspect prompts/ and catalog/prompt_index.csv. Add --execute only after reviewing the prompts and references.')
        return
    if not os.getenv('OPENAI_API_KEY'):
        parser.error('OPENAI_API_KEY environment variable required for --execute')
    if not args.model.startswith('gpt-image-2.6-'):
        print('WARNING: This script is mainly tested against the published 2.6 API request schema.')
    print('PAID API CALLS WILL BE MADE: confirm free credit balance and org limits first!')
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1,args.jobs)) as pool:
        futs=[pool.submit(save_one,c,args) for c in selected]
        for fut in concurrent.futures.as_completed(futs):
            cid,status,estimate=fut.result()
            print(cid, status, 'est. USD',estimate)

if __name__=='__main__':main()
