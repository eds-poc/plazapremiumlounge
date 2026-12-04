/*
 * 21/08/2017 - Created DCM
 * Advertiser Plaza Premium Lounge
 */

var DNdbmID = '8141010';
var DNsegment = 'visitor';
var DNCounter = 'counter';

if (typeof DNdbmID != 'undefined' && DNdbmID != null) {
	if (window.location.href.indexOf('booking') != -1 || window.location.href.indexOf('find') != -1) {
		DNsegment = 'intention';
	}
}

if (typeof DNdebug != 'undefined' && DNdebug != null) {
	console.log(DNsegment);
} else {
	!(function () {
		if (typeof DNdbmID != 'undefined' && DNdbmID != null) {
			var DNActivityType = 'visit0';
			var DNUnique = '';
			if (DNsegment.indexOf('intention') != -1) {
				DNActivityType = 'micro0';
				DNUnique = ';num=';
			}
			var axel = Math.random() + "";
			var a = axel * 10000000000000;
			var newIFrame = document.createElement('iframe');
			newIFrame.src = 'https://' + DNdbmID + '.fls.doubleclick.net/activityi;ltd=0;npa=0;src=' + DNdbmID + ';type=' + DNActivityType + ';cat=' + DNActivityType + ';u1=' + DNsegment + ';u27=' + DNCounter + ';dc_lat=;dc_rdid=;tag_for_child_directed_treatment=;ord=1' + DNUnique + a + '?';
			newIFrame.width = "0";
			newIFrame.frameBorder = "0";
			newIFrame.height = "0";
			newIFrame.style = "visibility: hidden; display: none; border: medium none;";
			var scriptNode = document.getElementsByTagName("body")[0];
			if (scriptNode) scriptNode.appendChild(newIFrame, scriptNode);
		}
	})();
}